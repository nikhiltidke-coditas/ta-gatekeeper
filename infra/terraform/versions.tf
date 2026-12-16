terraform {
  required_version = ">= 1.6.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }

  # Remote state (recommended for teams). Create the bucket + lock table once,
  # then uncomment and run `terraform init -migrate-state`.
  # backend "s3" {
  #   bucket         = "my-org-terraform-state"
  #   key            = "ta-gatekeeper/prod/terraform.tfstate"
  #   region         = "ap-south-1"
  #   dynamodb_table = "terraform-locks"
  #   encrypt        = true
  # }
}
