output "public_ip" {
  description = "Elastic IP. Create a DNS A record: <domain> -> this IP."
  value       = aws_eip.app.public_ip
}

output "instance_id" {
  description = "EC2 instance ID."
  value       = aws_instance.app.id
}

output "app_url" {
  description = "App URL once DNS resolves and Caddy has issued the certificate."
  value       = "https://${var.domain}"
}

output "dns_record" {
  description = "DNS record to create at your DNS provider."
  value       = "${var.domain}. 300 IN A ${aws_eip.app.public_ip}"
}

output "ssm_session_command" {
  description = "Shell on the VM without SSH (needs the AWS CLI + Session Manager plugin)."
  value       = "aws ssm start-session --region ${var.region} --target ${aws_instance.app.id}"
}

output "ssh_command" {
  description = "SSH command (only works if key_name and ssh_cidr are set)."
  value       = var.key_name == null || var.ssh_cidr == null ? "SSH disabled (key_name/ssh_cidr unset); use ssm_session_command" : "ssh ubuntu@${aws_eip.app.public_ip}"
}

output "copy_files_command" {
  description = "Copy the compose bundle to the VM (run from the repo root)."
  value       = "scp -r infra/docker-compose.yml infra/caddy infra/scripts ubuntu@${aws_eip.app.public_ip}:/opt/gatekeeper/"
}
