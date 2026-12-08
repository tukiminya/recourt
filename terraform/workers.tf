resource "cloudflare_worker" "recourt-api" {
  name       = "recourt-api"
  account_id = var.cloudflare_account_id
  observability = {
    enabled = true
    traces = {
      enabled = true
    }
  }
}

resource "cloudflare_worker" "recourt-frontend" {
  name       = "recourt-frontend"
  account_id = var.cloudflare_account_id
}

resource "cloudflare_worker" "recourt-extractor" {
  name       = "recourt-extractor"
  account_id = var.cloudflare_account_id
  observability = {
    enabled = true
    traces = {
      enabled = true
    }
  }
}

resource "cloudflare_worker" "recourt-internal" {
  name       = "recourt-internal"
  account_id = var.cloudflare_account_id
  observability = {
    enabled = true
    traces = {
      enabled = true
    }
  }
}

resource "cloudflare_worker" "recourt-renovate-scheduler" {
  name       = "recourt-renovate-scheduler"
  account_id = var.cloudflare_account_id
  observability = {
    enabled = true
    traces = {
      enabled = true
    }
  }
}

removed {
  from = cloudflare_worker.recourt-renovate-scheduler

  lifecycle {
    destroy = false
  }
}
