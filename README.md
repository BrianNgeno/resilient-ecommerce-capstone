# Resilient Container Platform & CI/CD Capstone

## Architecture Overview
- **Compute & Load Balancing:** Amazon ECS Fargate (`web` and `worker` services) behind a Multi-AZ Application Load Balancer (`us-east-1a` and `us-east-1b`).
- **Database & Cache:** Amazon RDS Multi-AZ with Amazon ElastiCache (Redis/Valkey) for read caching.
- **Asynchronous Scaling:** Amazon SQS decouples order ingestion from worker processing, with target-tracking auto scaling on queue depth.
- **Disaster Recovery:** AWS Backup daily snapshot plan + Route 53 DNS health check failover to an S3 static maintenance page.
- **CI/CD:** AWS CodePipeline + AWS CodeBuild building Docker images for `web` and `worker`, pushing to Amazon ECR, and updating ECS.

## Architecture Diagram
![Architecture Diagram](./docs/architecture-diagram.png)

## CI/CD Proof
![CodePipeline Execution](./docs/codepipeline-success.png)

## Scaling Proof
![CloudWatch Scaling Metric](./docs/cloudwatch-scaling.png)

## DR Runbook & Failover Proof
- **Backup Plan:** Automated daily backups via AWS Backup vault (`ecommerce-capstone-backup-vault`) for resources tagged `BackupDaily=true`.
- **Simulated Failover:** Document how you tested Route 53 failover (or RDS Multi-AZ failover) and attach `./docs/route53-failover.png`.