provider "aws" {
  region = var.region

  default_tags {
    tags = merge({
      Project     = "ta-gatekeeper"
      Environment = var.environment
      ManagedBy   = "terraform"
    }, var.tags)
  }
}

locals {
  name = "ta-gatekeeper-${var.environment}"
}

# --- Network: the account's default VPC keeps this simple ---------------------

data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
  filter {
    name   = "default-for-az"
    values = ["true"]
  }
}

data "aws_ec2_instance_type_offerings" "available" {
  filter {
    name   = "instance-type"
    values = [var.instance_type]
  }
  location_type = "availability-zone"
}

data "aws_subnet" "selected" {
  for_each = toset(data.aws_subnets.default.ids)
  id       = each.value
}

locals {
  # First default subnet in an AZ that offers the instance type.
  subnet_id = sort([
    for s in data.aws_subnet.selected : s.id
    if contains(data.aws_ec2_instance_type_offerings.available.locations, s.availability_zone)
  ])[0]
}

# Ubuntu 24.04 LTS (Noble), Canonical's official images.
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

# --- Security group --------------------------------------------------------------

resource "aws_security_group" "app" {
  name        = "${local.name}-sg"
  description = "GateKeeper: HTTP/HTTPS public, SSH restricted"
  vpc_id      = data.aws_vpc.default.id

  tags = { Name = "${local.name}-sg" }
}

# Public web server: 80/443 must be reachable from anywhere (Caddy serves the app + ACME).
#trivy:ignore:AVD-AWS-0107
resource "aws_vpc_security_group_ingress_rule" "http" {
  security_group_id = aws_security_group.app.id
  description       = "HTTP (ACME challenge + redirect to HTTPS)"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
}

# Public web server: 80/443 must be reachable from anywhere (Caddy serves the app + ACME).
#trivy:ignore:AVD-AWS-0107
resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id = aws_security_group.app.id
  description       = "HTTPS"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
}

# Public web server: 80/443 must be reachable from anywhere (Caddy serves the app + ACME).
#trivy:ignore:AVD-AWS-0107
resource "aws_vpc_security_group_ingress_rule" "https_quic" {
  security_group_id = aws_security_group.app.id
  description       = "HTTP/3 (QUIC)"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "udp"
  from_port         = 443
  to_port           = 443
}

resource "aws_vpc_security_group_ingress_rule" "ssh" {
  count             = var.ssh_cidr == null ? 0 : 1
  security_group_id = aws_security_group.app.id
  description       = "SSH (restricted)"
  cidr_ipv4         = var.ssh_cidr
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
}

# Egress is needed for GHCR image pulls, Let's Encrypt, OS updates and SSM; no fixed IP ranges exist for these.
#trivy:ignore:AVD-AWS-0104
resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.app.id
  description       = "Outbound (image pulls, ACME, OS updates, SSM)"
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

# --- IAM: SSM Session Manager (SSH optional) + optional backup bucket --------------

data "aws_iam_policy_document" "assume_ec2" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "instance" {
  name               = "${local.name}-instance"
  assume_role_policy = data.aws_iam_policy_document.assume_ec2.json
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.instance.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "backup" {
  count = var.backup_bucket_arn == null ? 0 : 1
  statement {
    actions   = ["s3:PutObject"]
    resources = ["${var.backup_bucket_arn}/gatekeeper/*"]
  }
}

resource "aws_iam_role_policy" "backup" {
  count  = var.backup_bucket_arn == null ? 0 : 1
  name   = "backup-put"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.backup[0].json
}

resource "aws_iam_instance_profile" "instance" {
  name = "${local.name}-instance"
  role = aws_iam_role.instance.name
}

# --- EC2 instance ------------------------------------------------------------------

resource "aws_instance" "app" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  subnet_id              = local.subnet_id
  vpc_security_group_ids = [aws_security_group.app.id]
  iam_instance_profile   = aws_iam_instance_profile.instance.name
  key_name               = var.key_name

  user_data = templatefile("${path.module}/user_data.yaml.tftpl", {
    domain                = var.domain
    image_tag             = var.image_tag
    deploy_user           = var.deploy_user
    deploy_ssh_public_key = trimspace(var.deploy_ssh_public_key)
  })
  user_data_replace_on_change = false

  metadata_options {
    http_tokens                 = "required" # IMDSv2 only
    http_put_response_hop_limit = 1          # containers cannot reach IMDS
    http_endpoint               = "enabled"
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_size_gb
    encrypted             = true
    delete_on_termination = true
    tags                  = { Name = "${local.name}-root" }
  }

  credit_specification {
    cpu_credits = "standard"
  }

  monitoring              = false
  disable_api_termination = true

  tags = { Name = local.name }

  lifecycle {
    # A newer Ubuntu AMI must not silently replace the VM (and its data).
    ignore_changes = [ami, user_data]
  }
}

resource "aws_eip" "app" {
  domain   = "vpc"
  instance = aws_instance.app.id
  tags     = { Name = "${local.name}-eip" }
}
