variable "region" {
  description = "AWS region to deploy into."
  type        = string
  default     = "ap-south-1"
}

variable "environment" {
  description = "Environment name, used in resource names and tags."
  type        = string
  default     = "prod"
}

variable "instance_type" {
  description = "EC2 instance type. t3.small (2 vCPU / 2 GiB) is plenty for one office."
  type        = string
  default     = "t3.small"
}

variable "root_volume_size_gb" {
  description = "Encrypted gp3 root volume size (holds Docker images, SQLite DB, photos, local backups)."
  type        = number
  default     = 20
}

variable "domain" {
  description = "Public hostname for the app (e.g. gatekeeper.example.com). Point its DNS A record at the Elastic IP output."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$", var.domain))
    error_message = "domain must be a bare hostname, without scheme or path."
  }
}

variable "ssh_cidr" {
  description = "CIDR allowed to SSH (port 22), e.g. your office IP /32. Set to null to close port 22 and use SSM Session Manager only. The release workflow's SSH deploy needs this to include the runner's egress (or use a self-hosted runner)."
  type        = string
  default     = null

  validation {
    condition     = var.ssh_cidr == null || can(cidrhost(var.ssh_cidr, 0))
    error_message = "ssh_cidr must be a valid CIDR block or null."
  }
}

variable "key_name" {
  description = "Existing EC2 key pair name for SSH. null = no key pair (SSM only)."
  type        = string
  default     = null
}

variable "image_tag" {
  description = "Initial GHCR image tag written into /opt/gatekeeper/.env on first boot (later deploys override it)."
  type        = string
  default     = "latest"
}

variable "deploy_user" {
  description = "Linux user created for CI deploys (member of the docker group)."
  type        = string
  default     = "deploy"
}

variable "deploy_ssh_public_key" {
  description = "Public key (OpenSSH format) authorised for deploy_user; pair of the DEPLOY_SSH_KEY GitHub secret. Empty = none."
  type        = string
  default     = ""
}

variable "backup_bucket_arn" {
  description = "Optional ARN of an existing S3 bucket for backups; grants the instance role s3:PutObject on it. null = no S3 access."
  type        = string
  default     = null
}

variable "tags" {
  description = "Extra tags merged into the default tags."
  type        = map(string)
  default     = {}
}
