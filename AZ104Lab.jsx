import { useState, useEffect, useCallback, useRef } from "react";

const ACCENT = "#00D4AA";
const BG_DARK = "#0B1120";
const BG_CARD = "#111827";
const BG_CODE = "#0D1117";
const BORDER = "#1E293B";
const TEXT = "#E2E8F0";
const TEXT_DIM = "#94A3B8";
const BLUE = "#3B82F6";
const AMBER = "#F59E0B";
const RED = "#EF4444";
const PURPLE = "#A78BFA";
const CYAN = "#22D3EE";

const DOMAINS = [
  { id: "identity", title: "Identities & Governance", weight: "20–25%", icon: "🛡️", color: "#6366F1", topics: 5 },
  { id: "storage", title: "Storage", weight: "15–20%", icon: "💾", color: CYAN, topics: 4 },
  { id: "compute", title: "Compute Resources", weight: "20–25%", icon: "⚡", color: ACCENT, topics: 5 },
  { id: "networking", title: "Virtual Networking", weight: "15–20%", icon: "🌐", color: AMBER, topics: 4 },
  { id: "monitor", title: "Monitor & Maintain", weight: "10–15%", icon: "📊", color: RED, topics: 4 },
];

const LABS = {
  identity: [
    {
      title: "Entra ID Users & Groups",
      examTopic: "Create users and groups • Manage user and group properties • Manage licenses",
      concepts: [
        "azurerm_user creates Entra ID (formerly Azure AD) users",
        "azurerm_group organizes users for RBAC assignment",
        "dynamic blocks let you assign multiple group members declaratively",
        "AZ-104 tests: SSPR configuration, bulk user operations, guest accounts"
      ],
      code: `# ── Entra ID Users & Groups ──────────────────────
# Maps to: Manage Microsoft Entra users and groups

terraform {
  required_providers {
    azuread = {
      source  = "hashicorp/azuread"
      version = "~> 2.47"
    }
  }
}

provider "azuread" {}

# ── Variables ────────────────────────────────────
variable "department_users" {
  type = map(object({
    display_name = string
    mail_nickname = string
    department   = string
  }))
  default = {
    "alice" = {
      display_name = "Alice Johnson"
      mail_nickname = "alice.johnson"
      department   = "Engineering"
    }
    "bob" = {
      display_name = "Bob Smith"
      mail_nickname = "bob.smith"
      department   = "Operations"
    }
  }
}

# ── Create Users ─────────────────────────────────
resource "azuread_user" "users" {
  for_each = var.department_users

  display_name        = each.value.display_name
  mail_nickname       = each.value.mail_nickname
  user_principal_name = "\${each.value.mail_nickname}@yourdomain.com"
  password            = "ChangeMe123!"   # Use Key Vault in prod!
  department          = each.value.department

  # Force password change on first login
  force_password_change = true
}

# ── Security Group ───────────────────────────────
resource "azuread_group" "engineering" {
  display_name     = "SG-Engineering"
  security_enabled = true
  description      = "Engineering department security group"

  # Dynamic membership (requires P1 license)
  # dynamic_membership {
  #   enabled = true
  #   rule    = "user.department -eq \\"Engineering\\""
  # }
}

# ── Group Membership ─────────────────────────────
resource "azuread_group_member" "eng_members" {
  for_each = {
    for k, v in var.department_users : k => v
    if v.department == "Engineering"
  }

  group_object_id  = azuread_group.engineering.id
  member_object_id = azuread_user.users[each.key].id
}

# ── Outputs ──────────────────────────────────────
output "user_ids" {
  value = {
    for k, u in azuread_user.users :
    k => u.object_id
  }
}`
    },
    {
      title: "RBAC Role Assignments",
      examTopic: "Manage built-in Azure roles • Assign roles at different scopes • Interpret access assignments",
      concepts: [
        "azurerm_role_assignment binds a principal to a role at a scope",
        "Scopes: management group → subscription → resource group → resource",
        "Built-in roles: Owner, Contributor, Reader, User Access Admin",
        "AZ-104 tests: least privilege, custom roles, deny assignments"
      ],
      code: `# ── RBAC Role Assignments ────────────────────────
# Maps to: Manage access to Azure resources

data "azurerm_subscription" "current" {}

data "azurerm_client_config" "current" {}

# ── Resource Group Scope ─────────────────────────
resource "azurerm_resource_group" "app" {
  name     = "rg-app-prod"
  location = "eastus"
}

# ── Assign Contributor at Resource Group ─────────
resource "azurerm_role_assignment" "rg_contributor" {
  scope                = azurerm_resource_group.app.id
  role_definition_name = "Contributor"
  principal_id         = azuread_group.engineering.id

  # Contributor can manage resources but NOT grant
  # access to others (no Microsoft.Authorization/*)
}

# ── Assign Reader at Subscription ────────────────
resource "azurerm_role_assignment" "sub_reader" {
  scope                = data.azurerm_subscription.current.id
  role_definition_name = "Reader"
  principal_id         = azuread_group.engineering.id
}

# ── Custom Role Definition ───────────────────────
resource "azurerm_role_definition" "vm_operator" {
  name        = "VM Operator"
  scope       = data.azurerm_subscription.current.id
  description = "Start, stop, and restart VMs only"

  permissions {
    actions = [
      "Microsoft.Compute/virtualMachines/start/action",
      "Microsoft.Compute/virtualMachines/restart/action",
      "Microsoft.Compute/virtualMachines/deallocate/action",
      "Microsoft.Compute/virtualMachines/read",
      "Microsoft.Resources/subscriptions/resourceGroups/read",
    ]
    not_actions = []
  }

  assignable_scopes = [
    data.azurerm_subscription.current.id
  ]
}

# ── Assign Custom Role ───────────────────────────
resource "azurerm_role_assignment" "vm_ops" {
  scope              = azurerm_resource_group.app.id
  role_definition_id = azurerm_role_definition.vm_operator.role_definition_resource_id
  principal_id       = azuread_group.engineering.id
}

# KEY EXAM CONCEPT:
# Role = what actions are allowed
# Principal = who gets the role (user, group, SP)
# Scope = where the role applies
# Inheritance flows DOWN: sub → RG → resource`
    },
    {
      title: "Azure Policy & Governance",
      examTopic: "Implement and manage Azure Policy • Configure resource locks • Apply and manage tags",
      concepts: [
        "azurerm_policy_assignment enforces organizational standards",
        "azurerm_management_lock prevents accidental deletion/modification",
        "Tags enable cost tracking, ownership, and environment classification",
        "AZ-104 tests: policy effects (Deny, Audit, DeployIfNotExists), tag inheritance"
      ],
      code: `# ── Azure Policy & Governance ────────────────────
# Maps to: Manage Azure subscriptions and governance

# ── Require Tags Policy ──────────────────────────
resource "azurerm_resource_group" "governed" {
  name     = "rg-governed-prod"
  location = "eastus"

  tags = {
    Environment = "Production"
    CostCenter  = "IT-1001"
    Owner       = "platform-team"
    ManagedBy   = "Terraform"
  }
}

# ── Built-in Policy: Require a Tag ───────────────
data "azurerm_policy_definition" "require_tag" {
  display_name = "Require a tag on resources"
}

resource "azurerm_resource_group_policy_assignment" "require_env_tag" {
  name                 = "require-environment-tag"
  resource_group_id    = azurerm_resource_group.governed.id
  policy_definition_id = data.azurerm_policy_definition.require_tag.id

  parameters = jsonencode({
    tagName = { value = "Environment" }
  })

  # Policy Effects (AZ-104 must-know):
  # Deny         → Block non-compliant resources
  # Audit        → Log non-compliance, allow creation
  # AuditIfNotExists → Audit if related resource missing
  # DeployIfNotExists → Auto-remediate
  # Modify       → Add/update tags on existing resources
  # Disabled     → Turn off without deleting
}

# ── Allowed Locations Policy ─────────────────────
data "azurerm_policy_definition" "allowed_locations" {
  display_name = "Allowed locations"
}

resource "azurerm_resource_group_policy_assignment" "locations" {
  name                 = "allowed-locations"
  resource_group_id    = azurerm_resource_group.governed.id
  policy_definition_id = data.azurerm_policy_definition.allowed_locations.id

  parameters = jsonencode({
    listOfAllowedLocations = {
      value = ["eastus", "eastus2", "westus2"]
    }
  })
}

# ── Resource Lock (Delete) ───────────────────────
resource "azurerm_management_lock" "rg_lock" {
  name       = "no-delete"
  scope      = azurerm_resource_group.governed.id
  lock_level = "CanNotDelete"   # or "ReadOnly"
  notes      = "Prevent accidental deletion"

  # KEY EXAM CONCEPT:
  # CanNotDelete → Resources can be modified but not deleted
  # ReadOnly     → Resources cannot be modified OR deleted
  # Locks are inherited by child resources
  # Even Owners must remove the lock before deleting
}

# ── Cost Management (budgets) ────────────────────
resource "azurerm_consumption_budget_resource_group" "monthly" {
  name              = "monthly-budget"
  resource_group_id = azurerm_resource_group.governed.id

  amount     = 500
  time_grain = "Monthly"

  time_period {
    start_date = "2025-01-01T00:00:00Z"
    end_date   = "2026-12-31T00:00:00Z"
  }

  notification {
    operator       = "GreaterThanOrEqualTo"
    threshold      = 80
    contact_emails = ["admin@company.com"]
  }
}`
    },
    {
      title: "Management Groups & Subscriptions",
      examTopic: "Configure management groups • Manage subscriptions • Azure Advisor recommendations",
      concepts: [
        "Management groups create a hierarchy ABOVE subscriptions",
        "Policies assigned at management group cascade to all child subs",
        "Root management group exists by default and cannot be moved",
        "AZ-104 tests: hierarchy limits (6 levels deep), moving subscriptions"
      ],
      code: `# ── Management Groups & Subscriptions ────────────
# Maps to: Manage subscriptions and governance

# ── Management Group Hierarchy ───────────────────
#   Root Management Group
#   ├── mg-production
#   │   ├── Sub: prod-workloads
#   │   └── Sub: prod-shared
#   └── mg-development
#       └── Sub: dev-sandbox

resource "azurerm_management_group" "production" {
  display_name = "Production"
  # parent defaults to Tenant Root Group
}

resource "azurerm_management_group" "development" {
  display_name = "Development"
}

# ── Move Subscription into Management Group ──────
resource "azurerm_management_group_subscription_association" "prod_sub" {
  management_group_id = azurerm_management_group.production.id
  subscription_id     = "/subscriptions/00000000-0000-0000-0000-000000000001"
}

# ── Policy at Management Group Level ─────────────
# This policy cascades to ALL subscriptions underneath
resource "azurerm_management_group_policy_assignment" "prod_locations" {
  name                 = "prod-allowed-locations"
  management_group_id  = azurerm_management_group.production.id
  policy_definition_id = data.azurerm_policy_definition.allowed_locations.id

  parameters = jsonencode({
    listOfAllowedLocations = {
      value = ["eastus", "westus2"]
    }
  })
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Management Group Hierarchy Rules:            │
# │ • Max 6 levels of depth (excl. root)         │
# │ • Each MG/sub can have only ONE parent       │
# │ • Policies and RBAC inherited downward        │
# │ • Root MG cannot be moved or deleted          │
# │ • Global Admin must elevate to manage root   │
# │ • 10,000 management groups per directory      │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "Conditional Access & MFA",
      examTopic: "Configure secure access • Self-service password reset • External users",
      concepts: [
        "Conditional Access policies are the if-then engine of Zero Trust",
        "Assignments: WHO + WHAT + WHERE → Grant/Block + Controls",
        "Terraform can manage CA policies via azuread provider",
        "AZ-104 tests: named locations, trusted devices, MFA enforcement"
      ],
      code: `# ── Conditional Access & Security ────────────────
# Maps to: Manage Microsoft Entra users and groups
# Note: Requires Azure AD P1/P2 license

# ── Named Location (Trusted Office) ─────────────
resource "azuread_named_location" "office" {
  display_name = "HQ-Office"

  ip {
    ip_ranges = [
      "203.0.113.0/24",
      "198.51.100.0/24",
    ]
    trusted = true
  }
}

# ── Conditional Access Policy ────────────────────
# Require MFA for all users outside trusted locations
resource "azuread_conditional_access_policy" "require_mfa_untrusted" {
  display_name = "Require MFA outside office"
  state        = "enabled"  # "enabled", "disabled", "enabledForReportingButNotEnforced"

  conditions {
    # WHO: All users except break-glass accounts
    users {
      included_users  = ["All"]
      excluded_groups = [azuread_group.break_glass.id]
    }

    # WHAT: All cloud apps
    applications {
      included_applications = ["All"]
    }

    # WHERE: Exclude trusted locations
    locations {
      included_locations = ["All"]
      excluded_locations = [azuread_named_location.office.id]
    }

    client_app_types = ["browser", "mobileAppsAndDesktopClients"]
  }

  # THEN: Require MFA
  grant_controls {
    operator          = "OR"
    built_in_controls = ["mfa"]
  }

  session_controls {
    sign_in_frequency        = 4
    sign_in_frequency_period = "hours"
  }
}

# ── Break-Glass Account ──────────────────────────
resource "azuread_group" "break_glass" {
  display_name     = "SG-BreakGlass-Exclude"
  security_enabled = true
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Conditional Access = Assignments + Controls  │
# │                                              │
# │ Assignments (IF):                            │
# │   • Users/Groups    → Who does this apply to │
# │   • Cloud apps      → Which apps             │
# │   • Conditions      → Where, device state,   │
# │                       sign-in risk, platform  │
# │                                              │
# │ Controls (THEN):                             │
# │   • Grant → MFA, compliant device, terms     │
# │   • Block → Deny access entirely             │
# │   • Session → Sign-in frequency, app-enforced│
# └──────────────────────────────────────────────┘`
    },
  ],
  storage: [
    {
      title: "Storage Accounts & Redundancy",
      examTopic: "Create and configure storage accounts • Configure Azure Storage redundancy",
      concepts: [
        "azurerm_storage_account creates blob, file, queue, table endpoints",
        "Redundancy: LRS, ZRS, GRS, RA-GRS, GZRS, RA-GZRS",
        "account_tier (Standard/Premium) + account_replication_type",
        "AZ-104 tests: choosing redundancy, failover, access tiers (Hot/Cool/Archive)"
      ],
      code: `# ── Storage Account & Redundancy ──────────────────
# Maps to: Configure and manage storage accounts

resource "azurerm_resource_group" "storage" {
  name     = "rg-storage-prod"
  location = "eastus"
}

# ── Standard Storage Account (GRS) ───────────────
resource "azurerm_storage_account" "main" {
  name                     = "stprodapp2025"  # globally unique
  resource_group_name      = azurerm_resource_group.storage.name
  location                 = azurerm_resource_group.storage.location
  account_tier             = "Standard"     # or "Premium"
  account_replication_type = "GRS"          # See redundancy table below
  account_kind             = "StorageV2"    # General-purpose v2

  # ── Access Tier ────────────────────────────────
  access_tier = "Hot"   # "Hot" or "Cool" (account-level default)

  # ── Security Settings ─────────────────────────
  min_tls_version                 = "TLS1_2"
  allow_nested_items_to_be_public = false
  shared_access_key_enabled       = true

  # ── Blob Properties ───────────────────────────
  blob_properties {
    versioning_enabled  = true
    change_feed_enabled = true

    # Soft delete for blobs
    delete_retention_policy {
      days = 30
    }

    # Soft delete for containers
    container_delete_retention_policy {
      days = 14
    }
  }

  # ── Encryption ────────────────────────────────
  # Azure Storage is encrypted at rest by default
  # (Microsoft-managed keys). You can use CMK:
  # identity { type = "SystemAssigned" }
  # customer_managed_key { ... }

  tags = {
    Environment = "Production"
  }
}

# REDUNDANCY OPTIONS (AZ-104 must-know):
# ┌────────┬──────────────────────────────────────┐
# │ LRS    │ 3 copies in 1 datacenter             │
# │ ZRS    │ 3 copies across 3 zones (1 region)   │
# │ GRS    │ LRS + async copy to paired region     │
# │ RA-GRS │ GRS + read access to secondary        │
# │ GZRS   │ ZRS + async copy to paired region     │
# │RA-GZRS │ GZRS + read access to secondary       │
# └────────┴──────────────────────────────────────┘`
    },
    {
      title: "Blob Storage & Lifecycle",
      examTopic: "Create containers in Blob Storage • Configure storage tiers • Configure blob lifecycle management",
      concepts: [
        "azurerm_storage_container creates blob containers",
        "Lifecycle rules auto-move blobs between Hot → Cool → Archive → Delete",
        "Blob types: Block (files), Append (logs), Page (disks)",
        "AZ-104 tests: access tiers, lifecycle policies, rehydration from Archive"
      ],
      code: `# ── Blob Storage & Lifecycle Management ──────────
# Maps to: Configure Azure Files and Azure Blob Storage

# ── Blob Container ───────────────────────────────
resource "azurerm_storage_container" "data" {
  name                  = "application-data"
  storage_account_id    = azurerm_storage_account.main.id
  container_access_type = "private"  # "blob", "container", "private"

  # private   → No anonymous access (recommended)
  # blob      → Anonymous read for blobs only
  # container → Anonymous read for container + blobs
}

resource "azurerm_storage_container" "logs" {
  name                  = "audit-logs"
  storage_account_id    = azurerm_storage_account.main.id
  container_access_type = "private"
}

# ── Lifecycle Management Policy ──────────────────
resource "azurerm_storage_management_policy" "lifecycle" {
  storage_account_id = azurerm_storage_account.main.id

  rule {
    name    = "move-to-cool"
    enabled = true

    filters {
      prefix_match = ["application-data/"]
      blob_types   = ["blockBlob"]
    }

    actions {
      base_blob {
        # Move to Cool after 30 days
        tier_to_cool_after_days_since_modification_greater_than = 30
        # Move to Archive after 90 days
        tier_to_archive_after_days_since_modification_greater_than = 90
        # Delete after 365 days
        delete_after_days_since_modification_greater_than = 365
      }
      snapshot {
        delete_after_days_since_creation_greater_than = 60
      }
      version {
        delete_after_days_since_creation = 90
      }
    }
  }

  rule {
    name    = "cleanup-logs"
    enabled = true

    filters {
      prefix_match = ["audit-logs/"]
      blob_types   = ["appendBlob"]
    }

    actions {
      base_blob {
        delete_after_days_since_modification_greater_than = 180
      }
    }
  }
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Access Tiers:                                │
# │   Hot     → Frequent access, higher storage  │
# │             cost, lower access cost           │
# │   Cool    → Infrequent (30+ days), lower     │
# │             storage, higher access cost       │
# │   Cold    → Rare access (90+ days)            │
# │   Archive → Offline, lowest storage cost,     │
# │             requires rehydration (hours)       │
# │                                              │
# │ Rehydration from Archive:                    │
# │   Standard priority → up to 15 hours         │
# │   High priority     → under 1 hour           │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "SAS Tokens & Network Rules",
      examTopic: "Create and use SAS tokens • Configure Azure Storage firewalls and virtual networks",
      concepts: [
        "SAS tokens grant scoped, time-limited access without sharing keys",
        "Service SAS vs Account SAS vs User Delegation SAS",
        "Network rules restrict storage to specific VNets/IPs",
        "AZ-104 tests: stored access policies, IP firewall, service endpoints"
      ],
      code: `# ── SAS Tokens & Network Security ────────────────
# Maps to: Configure access to storage

# ── Storage Account with Network Rules ───────────
resource "azurerm_storage_account" "secure" {
  name                     = "stsecureprod2025"
  resource_group_name      = azurerm_resource_group.storage.name
  location                 = azurerm_resource_group.storage.location
  account_tier             = "Standard"
  account_replication_type = "LRS"

  # ── Network Rules (Firewall) ──────────────────
  network_rules {
    default_action = "Deny"  # Block by default

    # Allow specific IPs
    ip_rules = ["203.0.113.50"]

    # Allow specific VNet subnets (service endpoints)
    virtual_network_subnet_ids = [
      azurerm_subnet.app.id
    ]

    # Azure services bypass
    bypass = ["AzureServices", "Logging", "Metrics"]
  }
}

# ── Generate Account-Level SAS ───────────────────
data "azurerm_storage_account_sas" "readonly" {
  connection_string = azurerm_storage_account.secure.primary_connection_string
  https_only        = true
  signed_version    = "2022-11-02"

  # Validity period
  start  = "2025-01-01T00:00:00Z"
  expiry = "2025-12-31T23:59:59Z"

  # Resource types accessible
  resource_types {
    service   = false
    container = true
    object    = true
  }

  # Services accessible
  services {
    blob  = true
    queue = false
    table = false
    file  = false
  }

  # Permissions
  permissions {
    read    = true
    write   = false
    delete  = false
    list    = true
    add     = false
    create  = false
    update  = false
    process = false
    tag     = false
    filter  = false
  }
}

output "sas_url_sensitive" {
  value     = "https://\${azurerm_storage_account.secure.name}.blob.core.windows.net\${data.azurerm_storage_account_sas.readonly.sas}"
  sensitive = true
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ SAS Token Types:                             │
# │  • User Delegation SAS (most secure)         │
# │    → Signed with Entra ID credentials        │
# │  • Service SAS                               │
# │    → Scoped to one service (blob/file/etc)   │
# │  • Account SAS                               │
# │    → Scoped to one or more services          │
# │                                              │
# │ Stored Access Policy:                        │
# │  • Defined on the container                  │
# │  • SAS references the policy by name         │
# │  • Can revoke by deleting/modifying policy   │
# │  • Up to 5 per container                     │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "Azure Files & File Sync",
      examTopic: "Create and configure a file share in Azure Storage • Configure identity-based access for Azure Files",
      concepts: [
        "azurerm_storage_share creates SMB/NFS file shares",
        "Identity-based access enables AD DS or Entra DS authentication",
        "Snapshots provide point-in-time recovery for shares",
        "AZ-104 tests: SMB vs NFS, share snapshots, soft delete for shares"
      ],
      code: `# ── Azure Files ──────────────────────────────────
# Maps to: Configure Azure Files and Azure Blob Storage

# ── File Share ───────────────────────────────────
resource "azurerm_storage_share" "team_share" {
  name               = "team-documents"
  storage_account_id = azurerm_storage_account.main.id
  quota              = 100   # GB

  access_tier = "TransactionOptimized"
  # Tiers: TransactionOptimized, Hot, Cool, Premium
  # Premium requires Premium storage account
}

# ── Enable Soft Delete for Shares ────────────────
# Configured in the storage account's share_properties
resource "azurerm_storage_account" "files_account" {
  name                     = "stfilesprod2025"
  resource_group_name      = azurerm_resource_group.storage.name
  location                 = azurerm_resource_group.storage.location
  account_tier             = "Standard"
  account_replication_type = "ZRS"

  share_properties {
    retention_policy {
      days = 14   # Soft delete retention
    }

    smb {
      versions             = ["SMB3.1.1"]
      authentication_types = ["Kerberos"]
      channel_encryption   = ["AES-256-GCM"]
    }
  }
}

# ── Upload a file (for reference) ────────────────
# Use AzCopy in CI/CD:
#   azcopy copy "local/path" \\
#     "https://stfilesprod2025.file.core.windows.net/team-documents?SAS_TOKEN"

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Azure Files Protocols:                       │
# │   SMB 3.x → Windows/Linux/macOS (port 445)  │
# │   NFS 4.1 → Linux only, Premium tier only   │
# │                                              │
# │ Identity-Based Auth:                         │
# │   • On-prem AD DS (hybrid with AD Connect)  │
# │   • Microsoft Entra Domain Services          │
# │   • Microsoft Entra Kerberos (hybrid users)  │
# │                                              │
# │ AzCopy vs Storage Explorer:                  │
# │   AzCopy → CLI tool, scripting, bulk ops     │
# │   Explorer → GUI, interactive management     │
# │   Both support Blob and File services        │
# └──────────────────────────────────────────────┘`
    },
  ],
  compute: [
    {
      title: "Virtual Machines",
      examTopic: "Create a virtual machine • Manage VM sizes • Deploy to availability zones and sets",
      concepts: [
        "azurerm_linux/windows_virtual_machine provisions VMs",
        "Availability Sets use fault/update domains within one datacenter",
        "Availability Zones spread VMs across physically separate datacenters",
        "AZ-104 tests: VM sizing, disk encryption, moving VMs between RGs"
      ],
      code: `# ── Virtual Machines ─────────────────────────────
# Maps to: Create and configure virtual machines

resource "azurerm_resource_group" "compute" {
  name     = "rg-compute-prod"
  location = "eastus"
}

# ── Network Interface ────────────────────────────
resource "azurerm_network_interface" "vm_nic" {
  name                = "nic-vm-web-01"
  location            = azurerm_resource_group.compute.location
  resource_group_name = azurerm_resource_group.compute.name

  ip_configuration {
    name                          = "internal"
    subnet_id                     = azurerm_subnet.app.id
    private_ip_address_allocation = "Dynamic"
  }
}

# ── Linux Virtual Machine ────────────────────────
resource "azurerm_linux_virtual_machine" "web" {
  name                = "vm-web-01"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
  size                = "Standard_B2s"  # 2 vCPU, 4 GB RAM
  zone                = "1"             # Availability Zone

  admin_username = "azureuser"
  admin_ssh_key {
    username   = "azureuser"
    public_key = file("~/.ssh/id_rsa.pub")
  }

  network_interface_ids = [azurerm_network_interface.vm_nic.id]

  os_disk {
    name                 = "osdisk-web-01"
    caching              = "ReadWrite"
    storage_account_type = "Premium_LRS"  # SSD
    disk_size_gb         = 64
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-jammy"
    sku       = "22_04-lts-gen2"
    version   = "latest"
  }

  boot_diagnostics {
    storage_account_uri = azurerm_storage_account.main.primary_blob_endpoint
  }
}

# ── Managed Data Disk ────────────────────────────
resource "azurerm_managed_disk" "data" {
  name                 = "disk-data-web-01"
  location             = azurerm_resource_group.compute.location
  resource_group_name  = azurerm_resource_group.compute.name
  storage_account_type = "Premium_LRS"
  create_option        = "Empty"
  disk_size_gb         = 128
  zone                 = "1"
}

resource "azurerm_virtual_machine_data_disk_attachment" "data" {
  managed_disk_id    = azurerm_managed_disk.data.id
  virtual_machine_id = azurerm_linux_virtual_machine.web.id
  lun                = 0
  caching            = "ReadOnly"
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Availability Set vs Availability Zone:       │
# │   Set  → FD/UD within ONE datacenter (99.95%)│
# │   Zone → Separate datacenters in region       │
# │          (99.99% SLA)                         │
# │                                              │
# │ Disk Types:                                  │
# │   Standard HDD → Dev/test, backup            │
# │   Standard SSD → Web servers, light workloads │
# │   Premium SSD  → Production, I/O-intensive   │
# │   Ultra Disk   → SAP HANA, databases         │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "VM Scale Sets",
      examTopic: "Deploy and configure Azure Virtual Machine Scale Sets",
      concepts: [
        "VMSS automatically scales identical VMs based on demand",
        "Orchestration modes: Uniform (identical) vs Flexible",
        "Autoscale rules use metrics like CPU to add/remove instances",
        "AZ-104 tests: scaling policies, upgrade policies, health probes"
      ],
      code: `# ── VM Scale Sets ────────────────────────────────
# Maps to: Deploy and configure Azure VMSS

resource "azurerm_linux_virtual_machine_scale_set" "web" {
  name                = "vmss-web-prod"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
  sku                 = "Standard_B2s"
  instances           = 2       # Initial count

  admin_username = "azureuser"
  admin_ssh_key {
    username   = "azureuser"
    public_key = file("~/.ssh/id_rsa.pub")
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "0001-com-ubuntu-server-jammy"
    sku       = "22_04-lts-gen2"
    version   = "latest"
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
  }

  network_interface {
    name    = "nic-vmss"
    primary = true

    ip_configuration {
      name      = "internal"
      primary   = true
      subnet_id = azurerm_subnet.app.id

      load_balancer_backend_address_pool_ids = [
        azurerm_lb_backend_address_pool.web.id
      ]
    }
  }

  # Upgrade Policy
  upgrade_mode = "Automatic"   # or "Manual", "Rolling"

  zones = ["1", "2", "3"]     # Spread across all zones
}

# ── Autoscale Settings ───────────────────────────
resource "azurerm_monitor_autoscale_setting" "vmss" {
  name                = "autoscale-vmss-web"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
  target_resource_id  = azurerm_linux_virtual_machine_scale_set.web.id

  profile {
    name = "default"

    capacity {
      default = 2
      minimum = 2
      maximum = 10
    }

    # Scale OUT rule (add instances)
    rule {
      metric_trigger {
        metric_name        = "Percentage CPU"
        metric_resource_id = azurerm_linux_virtual_machine_scale_set.web.id
        time_grain         = "PT1M"
        statistic          = "Average"
        time_window        = "PT5M"
        time_aggregation   = "Average"
        operator           = "GreaterThan"
        threshold          = 75
      }
      scale_action {
        direction = "Increase"
        type      = "ChangeCount"
        value     = "2"
        cooldown  = "PT5M"
      }
    }

    # Scale IN rule (remove instances)
    rule {
      metric_trigger {
        metric_name        = "Percentage CPU"
        metric_resource_id = azurerm_linux_virtual_machine_scale_set.web.id
        time_grain         = "PT1M"
        statistic          = "Average"
        time_window        = "PT5M"
        time_aggregation   = "Average"
        operator           = "LessThan"
        threshold          = 25
      }
      scale_action {
        direction = "Decrease"
        type      = "ChangeCount"
        value     = "1"
        cooldown  = "PT5M"
      }
    }
  }
}`
    },
    {
      title: "ARM Templates & Bicep",
      examTopic: "Interpret ARM template or Bicep file • Deploy resources • Export deployment as template",
      concepts: [
        "Terraform is an alternative IaC tool to ARM/Bicep",
        "terraform plan ≈ ARM what-if; terraform apply ≈ ARM deployment",
        "AZ-104 tests ARM template structure: parameters, variables, resources, outputs",
        "Know how to convert between ARM JSON ↔ Bicep"
      ],
      code: `# ── ARM/Bicep vs Terraform Comparison ────────────
# Maps to: Automate deployment using ARM templates or Bicep

# While you're learning Terraform, AZ-104 tests ARM/Bicep!
# Here's how concepts map across:

# ┌──────────────────┬────────────────┬──────────────┐
# │ Concept          │ ARM/Bicep      │ Terraform    │
# ├──────────────────┼────────────────┼──────────────┤
# │ Variables        │ parameters {}  │ variable {}  │
# │ Local values     │ variables {}   │ locals {}    │
# │ Resources        │ resources []   │ resource {}  │
# │ Outputs          │ outputs {}     │ output {}    │
# │ Preview changes  │ what-if        │ plan         │
# │ Deploy           │ az deployment  │ apply        │
# │ State mgmt       │ Azure-managed  │ .tfstate     │
# │ Modules          │ modules/linked │ modules      │
# └──────────────────┴────────────────┴──────────────┘

# ── Deploy ARM Template via Terraform ────────────
# You can even deploy ARM templates FROM Terraform!
resource "azurerm_resource_group_template_deployment" "example" {
  name                = "arm-deployment-01"
  resource_group_name = azurerm_resource_group.compute.name
  deployment_mode     = "Incremental"  # or "Complete"

  # ARM template as inline JSON
  template_content = jsonencode({
    "$schema" = "https://schema.management.azure.com/schemas/2019-04-01/deploymentTemplate.json#"
    contentVersion = "1.0.0.0"
    parameters = {
      storageAccountName = {
        type = "string"
      }
    }
    resources = [{
      type       = "Microsoft.Storage/storageAccounts"
      apiVersion = "2023-01-01"
      name       = "[parameters('storageAccountName')]"
      location   = "[resourceGroup().location]"
      sku        = { name = "Standard_LRS" }
      kind       = "StorageV2"
    }]
    outputs = {
      storageId = {
        type  = "string"
        value = "[resourceId('Microsoft.Storage/storageAccounts', parameters('storageAccountName'))]"
      }
    }
  })

  parameters_content = jsonencode({
    storageAccountName = { value = "starmexample2025" }
  })
}

# KEY ARM TEMPLATE STRUCTURE (AZ-104 must-know):
# {
#   "$schema": "...",
#   "contentVersion": "1.0.0.0",
#   "parameters": {},    ← Input values
#   "variables": {},     ← Computed/reusable values
#   "functions": [],     ← User-defined functions
#   "resources": [],     ← Resources to deploy
#   "outputs": {}        ← Return values
# }
#
# Deployment Modes:
#   Incremental → Add/update, don't delete missing
#   Complete    → Delete resources not in template!`
    },
    {
      title: "Containers (ACI & Container Apps)",
      examTopic: "Provision Azure Container Instances • Provision Azure Container Apps • Manage sizing and scaling",
      concepts: [
        "ACI = simple, serverless single-container runs",
        "Container Apps = managed Kubernetes-lite with scaling",
        "ACR stores and manages container images",
        "AZ-104 tests: ACI vs ACA vs AKS, container groups, restart policies"
      ],
      code: `# ── Containers ───────────────────────────────────
# Maps to: Provision and manage containers

# ── Azure Container Registry ────────────────────
resource "azurerm_container_registry" "acr" {
  name                = "acrprodapp2025"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
  sku                 = "Standard"   # Basic, Standard, Premium
  admin_enabled       = false        # Use managed identity instead
}

# ── Azure Container Instance (ACI) ──────────────
resource "azurerm_container_group" "api" {
  name                = "aci-api-worker"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
  os_type             = "Linux"
  restart_policy      = "OnFailure"  # Always, OnFailure, Never

  container {
    name   = "api"
    image  = "acrprodapp2025.azurecr.io/api:latest"
    cpu    = "1.0"
    memory = "1.5"

    ports {
      port     = 8080
      protocol = "TCP"
    }

    environment_variables = {
      APP_ENV = "production"
    }
  }

  ip_address_type = "Public"
  dns_name_label  = "myapi-prod"
}

# ── Azure Container Apps ─────────────────────────
resource "azurerm_container_app_environment" "env" {
  name                = "cae-prod"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
}

resource "azurerm_container_app" "web" {
  name                         = "ca-web"
  resource_group_name          = azurerm_resource_group.compute.name
  container_app_environment_id = azurerm_container_app_environment.env.id
  revision_mode                = "Single"  # or "Multiple"

  template {
    min_replicas = 1
    max_replicas = 10

    container {
      name   = "web"
      image  = "acrprodapp2025.azurecr.io/web:latest"
      cpu    = 0.5
      memory = "1Gi"
    }

    # HTTP scaling rule
    http_scale_rule {
      name                = "http-scaling"
      concurrent_requests = "50"
    }
  }

  ingress {
    external_enabled = true
    target_port      = 3000

    traffic_weight {
      percentage      = 100
      latest_revision = true
    }
  }
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ ACI vs Container Apps vs AKS:                │
# │   ACI  → Simple, serverless, per-second bill │
# │          Best for: batch jobs, quick tasks    │
# │   ACA  → Managed, auto-scale, Dapr built-in  │
# │          Best for: microservices, APIs        │
# │   AKS  → Full Kubernetes, max control        │
# │          Best for: complex orchestration      │
# │          (AKS is NOT on AZ-104 exam)         │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "App Service & Deployment Slots",
      examTopic: "Provision App Service plan • Configure scaling • Configure deployment slots",
      concepts: [
        "App Service plan defines compute (SKU, scaling, OS)",
        "Deployment slots enable zero-downtime releases via swap",
        "Custom domains + TLS certificates for production apps",
        "AZ-104 tests: slot swaps, scaling (up vs out), backup config"
      ],
      code: `# ── App Service & Deployment Slots ────────────────
# Maps to: Create and configure Azure App Service

# ── App Service Plan ─────────────────────────────
resource "azurerm_service_plan" "main" {
  name                = "asp-prod-web"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
  os_type             = "Linux"
  sku_name            = "P1v3"   # Production tier with slots

  # SKU Tiers (AZ-104 must-know):
  # Free/Shared (F1/D1) → No SLA, no slots, no custom domains
  # Basic (B1-B3)       → Custom domains, manual scale
  # Standard (S1-S3)    → Auto-scale, 5 slots, backups
  # Premium (P1v3-P3v3) → More slots, VNET integration
}

# ── App Service ──────────────────────────────────
resource "azurerm_linux_web_app" "web" {
  name                = "app-prod-web-2025"
  resource_group_name = azurerm_resource_group.compute.name
  location            = azurerm_resource_group.compute.location
  service_plan_id     = azurerm_service_plan.main.id

  site_config {
    always_on = true

    application_stack {
      node_version = "20-lts"
    }
  }

  app_settings = {
    "WEBSITE_NODE_DEFAULT_VERSION" = "~20"
    "APP_ENV"                      = "production"
  }
}

# ── Staging Deployment Slot ──────────────────────
resource "azurerm_linux_web_app_slot" "staging" {
  name           = "staging"
  app_service_id = azurerm_linux_web_app.web.id

  site_config {
    always_on = true
    application_stack {
      node_version = "20-lts"
    }
  }

  app_settings = {
    "APP_ENV" = "staging"
    # Slot settings (sticky) don't swap:
    # Use slot_setting in azurerm_linux_web_app
  }
}

# ── Custom Domain + Managed Certificate ──────────
resource "azurerm_app_service_custom_hostname_binding" "www" {
  hostname            = "www.example.com"
  app_service_name    = azurerm_linux_web_app.web.name
  resource_group_name = azurerm_resource_group.compute.name
}

resource "azurerm_app_service_managed_certificate" "www" {
  custom_hostname_binding_id = azurerm_app_service_custom_hostname_binding.www.id
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Slot Swap:                                   │
# │   1. Staging slot receives new code          │
# │   2. Swap warms up staging, then switches    │
# │   3. Production slot becomes new staging     │
# │   4. If issues → swap back (instant rollback)│
# │                                              │
# │ Sticky Settings (don't swap):                │
# │   • Connection strings marked as "slot"      │
# │   • App settings marked as "slot"            │
# │   • Authentication settings                  │
# └──────────────────────────────────────────────┘`
    },
  ],
  networking: [
    {
      title: "Virtual Networks & Subnets",
      examTopic: "Create and configure virtual networks and subnets • Create and configure virtual network peering",
      concepts: [
        "azurerm_virtual_network defines the address space",
        "Subnets partition the VNet for workload isolation",
        "VNet peering connects VNets (non-transitive by default)",
        "AZ-104 tests: address planning, peering vs VPN, UDRs"
      ],
      code: `# ── Virtual Networks & Peering ────────────────────
# Maps to: Configure and manage virtual networks

resource "azurerm_resource_group" "network" {
  name     = "rg-network-prod"
  location = "eastus"
}

# ── Hub Virtual Network ─────────────────────────
resource "azurerm_virtual_network" "hub" {
  name                = "vnet-hub-eastus"
  address_space       = ["10.0.0.0/16"]
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
}

resource "azurerm_subnet" "firewall" {
  name                 = "AzureFirewallSubnet"  # Must be this name!
  resource_group_name  = azurerm_resource_group.network.name
  virtual_network_name = azurerm_virtual_network.hub.name
  address_prefixes     = ["10.0.1.0/26"]
}

resource "azurerm_subnet" "bastion" {
  name                 = "AzureBastionSubnet"   # Must be this name!
  resource_group_name  = azurerm_resource_group.network.name
  virtual_network_name = azurerm_virtual_network.hub.name
  address_prefixes     = ["10.0.2.0/26"]        # Min /26
}

# ── Spoke Virtual Network ───────────────────────
resource "azurerm_virtual_network" "spoke" {
  name                = "vnet-spoke-app"
  address_space       = ["10.1.0.0/16"]
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
}

resource "azurerm_subnet" "app" {
  name                 = "snet-app"
  resource_group_name  = azurerm_resource_group.network.name
  virtual_network_name = azurerm_virtual_network.spoke.name
  address_prefixes     = ["10.1.1.0/24"]

  # Service Endpoints for PaaS services
  service_endpoints = [
    "Microsoft.Storage",
    "Microsoft.Sql",
  ]
}

# ── VNet Peering (bidirectional) ─────────────────
resource "azurerm_virtual_network_peering" "hub_to_spoke" {
  name                      = "hub-to-spoke"
  resource_group_name       = azurerm_resource_group.network.name
  virtual_network_name      = azurerm_virtual_network.hub.name
  remote_virtual_network_id = azurerm_virtual_network.spoke.id

  allow_forwarded_traffic = true
  allow_gateway_transit   = true   # Hub has the gateway
}

resource "azurerm_virtual_network_peering" "spoke_to_hub" {
  name                      = "spoke-to-hub"
  resource_group_name       = azurerm_resource_group.network.name
  virtual_network_name      = azurerm_virtual_network.spoke.name
  remote_virtual_network_id = azurerm_virtual_network.hub.id

  allow_forwarded_traffic = true
  use_remote_gateways     = true   # Spoke uses hub's gateway
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ VNet Peering Rules:                          │
# │  • Non-transitive (A↔B, B↔C ≠ A↔C)         │
# │  • No overlapping address spaces             │
# │  • Works across regions (global peering)     │
# │  • Each direction configured independently   │
# │  • Gateway transit lets spoke use hub gateway│
# │                                              │
# │ Reserved Subnet Names:                       │
# │  • AzureFirewallSubnet (/26 min)             │
# │  • AzureBastionSubnet (/26 min)              │
# │  • GatewaySubnet (for VPN/ExpressRoute)      │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "NSGs & Application Security Groups",
      examTopic: "Create and configure NSGs and ASGs • Evaluate effective security rules",
      concepts: [
        "NSGs filter traffic with priority-ordered allow/deny rules",
        "ASGs let you group VMs logically instead of by IP",
        "NSGs can be applied to subnets or individual NICs",
        "AZ-104 tests: rule evaluation order, effective rules, default rules"
      ],
      code: `# ── NSGs & Application Security Groups ───────────
# Maps to: Configure secure access to virtual networks

# ── Application Security Groups ──────────────────
resource "azurerm_application_security_group" "web" {
  name                = "asg-web-servers"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
}

resource "azurerm_application_security_group" "db" {
  name                = "asg-db-servers"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
}

# ── Network Security Group ───────────────────────
resource "azurerm_network_security_group" "app" {
  name                = "nsg-app-subnet"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name

  # Allow HTTPS from Internet to Web servers
  security_rule {
    name                                       = "Allow-HTTPS-Inbound"
    priority                                   = 100  # Lower = higher priority
    direction                                  = "Inbound"
    access                                     = "Allow"
    protocol                                   = "Tcp"
    source_port_range                          = "*"
    destination_port_range                     = "443"
    source_address_prefix                      = "Internet"
    destination_application_security_group_ids = [azurerm_application_security_group.web.id]
  }

  # Allow Web → DB on port 5432
  security_rule {
    name                                       = "Allow-Web-to-DB"
    priority                                   = 200
    direction                                  = "Inbound"
    access                                     = "Allow"
    protocol                                   = "Tcp"
    source_port_range                          = "*"
    destination_port_range                     = "5432"
    source_application_security_group_ids      = [azurerm_application_security_group.web.id]
    destination_application_security_group_ids = [azurerm_application_security_group.db.id]
  }

  # Deny all other inbound (explicit)
  security_rule {
    name                       = "Deny-All-Inbound"
    priority                   = 4000
    direction                  = "Inbound"
    access                     = "Deny"
    protocol                   = "*"
    source_port_range          = "*"
    destination_port_range     = "*"
    source_address_prefix      = "*"
    destination_address_prefix = "*"
  }
}

# ── Associate NSG with Subnet ────────────────────
resource "azurerm_subnet_network_security_group_association" "app" {
  subnet_id                 = azurerm_subnet.app.id
  network_security_group_id = azurerm_network_security_group.app.id
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ NSG Rule Evaluation:                         │
# │  1. Rules processed by priority (low→high)   │
# │  2. First matching rule wins                 │
# │  3. Default rules (65000+) always exist:     │
# │     • Allow VNet inbound/outbound            │
# │     • Allow Azure LB inbound                 │
# │     • Deny all inbound (65500)               │
# │                                              │
# │ NSG Applied to Subnet + NIC:                 │
# │   Inbound:  Subnet NSG first → NIC NSG      │
# │   Outbound: NIC NSG first → Subnet NSG      │
# │   Traffic must pass BOTH to flow             │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "Azure Bastion & Private Endpoints",
      examTopic: "Implement Azure Bastion • Configure service endpoints • Configure private endpoints",
      concepts: [
        "Azure Bastion provides secure RDP/SSH without public IPs on VMs",
        "Service endpoints route PaaS traffic over Microsoft backbone",
        "Private endpoints give PaaS services a private IP in your VNet",
        "AZ-104 tests: Bastion SKUs, service vs private endpoints, DNS"
      ],
      code: `# ── Bastion & Private Endpoints ───────────────────
# Maps to: Configure secure access to virtual networks

# ── Azure Bastion ────────────────────────────────
resource "azurerm_public_ip" "bastion" {
  name                = "pip-bastion"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
  allocation_method   = "Static"
  sku                 = "Standard"
}

resource "azurerm_bastion_host" "main" {
  name                = "bastion-hub"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
  sku                 = "Standard"  # Basic or Standard

  ip_configuration {
    name                 = "bastion-ip-config"
    subnet_id            = azurerm_subnet.bastion.id
    public_ip_address_id = azurerm_public_ip.bastion.id
  }

  # Standard SKU features:
  # • Native client support (az network bastion ssh)
  # • File upload/download
  # • Shareable links
  # • Connect to VMs in peered VNets
}

# ── Private Endpoint for Storage ─────────────────
resource "azurerm_private_endpoint" "storage" {
  name                = "pe-storage-blob"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
  subnet_id           = azurerm_subnet.app.id

  private_service_connection {
    name                           = "psc-storage"
    private_connection_resource_id = azurerm_storage_account.main.id
    subresource_names              = ["blob"]  # blob, file, table, queue
    is_manual_connection           = false
  }

  # DNS is critical for private endpoints!
  private_dns_zone_group {
    name = "default"
    private_dns_zone_ids = [
      azurerm_private_dns_zone.blob.id
    ]
  }
}

# ── Private DNS Zone ─────────────────────────────
resource "azurerm_private_dns_zone" "blob" {
  name                = "privatelink.blob.core.windows.net"
  resource_group_name = azurerm_resource_group.network.name
}

resource "azurerm_private_dns_zone_virtual_network_link" "blob" {
  name                  = "link-blob-dns"
  resource_group_name   = azurerm_resource_group.network.name
  private_dns_zone_name = azurerm_private_dns_zone.blob.name
  virtual_network_id    = azurerm_virtual_network.spoke.id
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Service Endpoint vs Private Endpoint:        │
# │                                              │
# │ Service Endpoint:                            │
# │  • Traffic stays on MS backbone              │
# │  • PaaS keeps its public IP                  │
# │  • Free, simpler to configure                │
# │  • Source IP = VM's private IP               │
# │                                              │
# │ Private Endpoint:                            │
# │  • PaaS gets a private IP in YOUR VNet       │
# │  • Accessible from on-prem via VPN/ER        │
# │  • Requires Private DNS zone for resolution  │
# │  • Per-endpoint cost                         │
# │  • More secure (no public exposure)          │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "Azure DNS & Load Balancer",
      examTopic: "Configure Azure DNS • Configure an internal or public load balancer • Troubleshoot load balancing",
      concepts: [
        "Azure DNS hosts DNS zones and manages records",
        "Azure Load Balancer operates at Layer 4 (TCP/UDP)",
        "Standard LB supports availability zones and NSGs",
        "AZ-104 tests: public vs internal LB, health probes, NAT rules"
      ],
      code: `# ── Azure DNS & Load Balancer ─────────────────────
# Maps to: Configure name resolution and load balancing

# ── Azure DNS Zone ───────────────────────────────
resource "azurerm_dns_zone" "public" {
  name                = "example.com"
  resource_group_name = azurerm_resource_group.network.name
}

resource "azurerm_dns_a_record" "www" {
  name                = "www"
  zone_name           = azurerm_dns_zone.public.name
  resource_group_name = azurerm_resource_group.network.name
  ttl                 = 300
  target_resource_id  = azurerm_public_ip.lb.id  # Alias record
}

resource "azurerm_dns_cname_record" "api" {
  name                = "api"
  zone_name           = azurerm_dns_zone.public.name
  resource_group_name = azurerm_resource_group.network.name
  ttl                 = 300
  record              = "app-prod-web-2025.azurewebsites.net"
}

# ── Public Load Balancer ─────────────────────────
resource "azurerm_public_ip" "lb" {
  name                = "pip-lb-web"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
  allocation_method   = "Static"
  sku                 = "Standard"  # Standard required for zones
}

resource "azurerm_lb" "web" {
  name                = "lb-web-prod"
  location            = azurerm_resource_group.network.location
  resource_group_name = azurerm_resource_group.network.name
  sku                 = "Standard"

  frontend_ip_configuration {
    name                 = "frontend"
    public_ip_address_id = azurerm_public_ip.lb.id
  }
}

resource "azurerm_lb_backend_address_pool" "web" {
  loadbalancer_id = azurerm_lb.web.id
  name            = "backend-web"
}

# ── Health Probe ─────────────────────────────────
resource "azurerm_lb_probe" "http" {
  loadbalancer_id = azurerm_lb.web.id
  name            = "probe-http"
  protocol        = "Http"
  port            = 80
  request_path    = "/health"
  interval_in_seconds     = 15
  number_of_probes        = 2
}

# ── Load Balancing Rule ──────────────────────────
resource "azurerm_lb_rule" "http" {
  loadbalancer_id                = azurerm_lb.web.id
  name                           = "rule-http"
  protocol                       = "Tcp"
  frontend_port                  = 80
  backend_port                   = 80
  frontend_ip_configuration_name = "frontend"
  backend_address_pool_ids       = [azurerm_lb_backend_address_pool.web.id]
  probe_id                       = azurerm_lb_probe.http.id
  disable_outbound_snat          = true
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Load Balancer SKUs:                          │
# │   Basic    → No zones, no SLA, NSG optional  │
# │   Standard → Zones, 99.99% SLA, NSG required │
# │                                              │
# │ Public LB vs Internal LB:                    │
# │   Public   → Internet-facing, public IP      │
# │   Internal → VNet only, private IP           │
# │                                              │
# │ Distribution Modes:                          │
# │   Default  → 5-tuple hash (src/dst IP+port+  │
# │              protocol)                        │
# │   Source IP → 2-tuple (session persistence)  │
# └──────────────────────────────────────────────┘`
    },
  ],
  monitor: [
    {
      title: "Azure Monitor & Log Analytics",
      examTopic: "Interpret metrics • Configure log settings • Query and analyze logs",
      concepts: [
        "Azure Monitor collects metrics (numeric) and logs (structured)",
        "Log Analytics workspace stores and queries log data with KQL",
        "Diagnostic settings route platform logs to destinations",
        "AZ-104 tests: KQL basics, metric vs log alerts, data sources"
      ],
      code: `# ── Azure Monitor & Log Analytics ─────────────────
# Maps to: Monitor resources in Azure

resource "azurerm_resource_group" "monitor" {
  name     = "rg-monitor-prod"
  location = "eastus"
}

# ── Log Analytics Workspace ──────────────────────
resource "azurerm_log_analytics_workspace" "main" {
  name                = "law-prod-central"
  location            = azurerm_resource_group.monitor.location
  resource_group_name = azurerm_resource_group.monitor.name
  sku                 = "PerGB2018"
  retention_in_days   = 90   # 30-730 days
}

# ── Diagnostic Settings (send VM logs) ───────────
resource "azurerm_monitor_diagnostic_setting" "vm_diag" {
  name               = "diag-vm-web-01"
  target_resource_id = azurerm_linux_virtual_machine.web.id
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  metric {
    category = "AllMetrics"
    enabled  = true
  }
}

# ── Diagnostic Settings (NSG flow logs) ──────────
resource "azurerm_monitor_diagnostic_setting" "nsg_diag" {
  name               = "diag-nsg-app"
  target_resource_id = azurerm_network_security_group.app.id
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id

  enabled_log {
    category = "NetworkSecurityGroupEvent"
  }
  enabled_log {
    category = "NetworkSecurityGroupRuleCounter"
  }
}

# ── Azure Monitor Data Collection Rule ───────────
resource "azurerm_monitor_data_collection_rule" "vm_insights" {
  name                = "dcr-vm-insights"
  resource_group_name = azurerm_resource_group.monitor.name
  location            = azurerm_resource_group.monitor.location

  destinations {
    log_analytics {
      workspace_resource_id = azurerm_log_analytics_workspace.main.id
      name                  = "law-destination"
    }
  }

  data_flow {
    streams      = ["Microsoft-InsightsMetrics", "Microsoft-Perf"]
    destinations = ["law-destination"]
  }

  data_sources {
    performance_counter {
      name                          = "perfcounters"
      streams                       = ["Microsoft-Perf"]
      sampling_frequency_in_seconds = 60
      counter_specifiers = [
        "\\\\Processor(_Total)\\\\% Processor Time",
        "\\\\Memory\\\\Available Bytes",
        "\\\\LogicalDisk(_Total)\\\\% Free Space",
      ]
    }
  }
}

# SAMPLE KQL QUERIES (AZ-104 tests KQL basics):
# ┌──────────────────────────────────────────────┐
# │ // Find high CPU VMs in last hour            │
# │ Perf                                         │
# │ | where TimeGenerated > ago(1h)              │
# │ | where ObjectName == "Processor"            │
# │ | where CounterName == "% Processor Time"    │
# │ | summarize AvgCPU = avg(CounterValue)       │
# │   by Computer                                │
# │ | where AvgCPU > 80                          │
# │                                              │
# │ // Count failed sign-ins                     │
# │ SigninLogs                                   │
# │ | where ResultType != "0"                    │
# │ | summarize count() by UserPrincipalName     │
# │ | top 10 by count_                           │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "Alerts & Action Groups",
      examTopic: "Set up alert rules, action groups, and alert processing rules",
      concepts: [
        "Alert rules define condition + severity + action group",
        "Action groups define WHO gets notified and HOW",
        "Alert types: metric, log search, activity log, smart detection",
        "AZ-104 tests: alert severity levels (0-4), dynamic thresholds"
      ],
      code: `# ── Alerts & Action Groups ────────────────────────
# Maps to: Monitor resources in Azure

# ── Action Group ─────────────────────────────────
resource "azurerm_monitor_action_group" "ops_team" {
  name                = "ag-ops-team"
  resource_group_name = azurerm_resource_group.monitor.name
  short_name          = "OpsAlert"

  email_receiver {
    name          = "ops-email"
    email_address = "ops-team@company.com"
  }

  sms_receiver {
    name         = "oncall-sms"
    country_code = "1"
    phone_number = "5551234567"
  }

  webhook_receiver {
    name        = "pagerduty"
    service_uri = "https://events.pagerduty.com/integration/xxx/enqueue"
  }
}

# ── Metric Alert (High CPU) ─────────────────────
resource "azurerm_monitor_metric_alert" "cpu_high" {
  name                = "alert-cpu-high"
  resource_group_name = azurerm_resource_group.monitor.name
  scopes              = [azurerm_linux_virtual_machine.web.id]
  description         = "Alert when CPU > 80% for 5 minutes"
  severity            = 2  # 0=Critical, 1=Error, 2=Warning, 3=Info, 4=Verbose

  criteria {
    metric_namespace = "Microsoft.Compute/virtualMachines"
    metric_name      = "Percentage CPU"
    aggregation      = "Average"
    operator         = "GreaterThan"
    threshold        = 80
  }

  window_size        = "PT5M"   # Evaluation window
  frequency          = "PT1M"   # Check frequency

  action {
    action_group_id = azurerm_monitor_action_group.ops_team.id
  }
}

# ── Activity Log Alert (RG Delete) ──────────────
resource "azurerm_monitor_activity_log_alert" "rg_delete" {
  name                = "alert-rg-deleted"
  resource_group_name = azurerm_resource_group.monitor.name
  scopes              = ["/subscriptions/\${data.azurerm_subscription.current.subscription_id}"]

  criteria {
    operation_name = "Microsoft.Resources/subscriptions/resourceGroups/delete"
    category       = "Administrative"
    level          = "Critical"
  }

  action {
    action_group_id = azurerm_monitor_action_group.ops_team.id
  }
}

# ── Scheduled Query (Log-based Alert) ───────────
resource "azurerm_monitor_scheduled_query_rules_alert_v2" "failed_logins" {
  name                = "alert-failed-logins"
  resource_group_name = azurerm_resource_group.monitor.name
  location            = azurerm_resource_group.monitor.location

  scopes                    = [azurerm_log_analytics_workspace.main.id]
  evaluation_frequency      = "PT5M"
  window_duration           = "PT15M"
  severity                  = 1

  criteria {
    query = <<-KQL
      SigninLogs
      | where ResultType != "0"
      | summarize FailedCount = count() by UserPrincipalName
      | where FailedCount > 5
    KQL

    operator                = "GreaterThan"
    threshold               = 0
    time_aggregation_method = "Count"

    failing_periods {
      minimum_failing_periods_to_trigger_alert = 1
      number_of_evaluation_periods             = 1
    }
  }

  action {
    action_groups = [azurerm_monitor_action_group.ops_team.id]
  }
}`
    },
    {
      title: "Azure Backup",
      examTopic: "Create a Recovery Services vault • Create and configure a backup policy • Perform backup and restore",
      concepts: [
        "Recovery Services vault stores backup data in a region",
        "Backup policies define schedule and retention",
        "Supports VMs, SQL, Files, Blobs, and on-premises workloads",
        "AZ-104 tests: vault redundancy (LRS/GRS), instant restore, MARS agent"
      ],
      code: `# ── Azure Backup ─────────────────────────────────
# Maps to: Implement backup and recovery

# ── Recovery Services Vault ──────────────────────
resource "azurerm_recovery_services_vault" "main" {
  name                = "rsv-prod-eastus"
  location            = azurerm_resource_group.monitor.location
  resource_group_name = azurerm_resource_group.monitor.name
  sku                 = "Standard"

  # Storage redundancy for backup data
  storage_mode_type = "GeoRedundant"  # or "LocallyRedundant", "ZoneRedundant"

  soft_delete_enabled = true

  # Cross-region restore (requires GRS)
  cross_region_restore_enabled = true
}

# ── VM Backup Policy ─────────────────────────────
resource "azurerm_backup_policy_vm" "daily" {
  name                = "policy-vm-daily"
  resource_group_name = azurerm_resource_group.monitor.name
  recovery_vault_name = azurerm_recovery_services_vault.main.name

  timezone = "Eastern Standard Time"

  backup {
    frequency = "Daily"
    time      = "02:00"   # 2 AM EST
  }

  # Instant restore snapshot retention
  instant_restore_retention_days = 5

  retention_daily {
    count = 30    # Keep 30 daily backups
  }

  retention_weekly {
    count    = 12    # Keep 12 weekly
    weekdays = ["Sunday"]
  }

  retention_monthly {
    count    = 12    # Keep 12 monthly
    weekdays = ["Sunday"]
    weeks    = ["First"]
  }

  retention_yearly {
    count    = 3     # Keep 3 yearly
    weekdays = ["Sunday"]
    weeks    = ["First"]
    months   = ["January"]
  }
}

# ── Protect a VM ─────────────────────────────────
resource "azurerm_backup_protected_vm" "web" {
  resource_group_name = azurerm_resource_group.monitor.name
  recovery_vault_name = azurerm_recovery_services_vault.main.name
  source_vm_id        = azurerm_linux_virtual_machine.web.id
  backup_policy_id    = azurerm_backup_policy_vm.daily.id
}

# ── File Share Backup ────────────────────────────
resource "azurerm_backup_policy_file_share" "daily" {
  name                = "policy-fileshare-daily"
  resource_group_name = azurerm_resource_group.monitor.name
  recovery_vault_name = azurerm_recovery_services_vault.main.name

  timezone = "Eastern Standard Time"

  backup {
    frequency = "Daily"
    time      = "03:00"
  }

  retention_daily {
    count = 30
  }
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Backup Vault Redundancy:                     │
# │   LRS → 3 copies in 1 datacenter             │
# │   ZRS → 3 copies across zones                │
# │   GRS → LRS + paired region copy             │
# │                                              │
# │ Restore Options for VMs:                     │
# │   • Create new VM                            │
# │   • Replace existing VM disks                │
# │   • Restore disks only                       │
# │   • Cross-region restore (requires GRS)      │
# │                                              │
# │ Soft Delete:                                 │
# │   Retains deleted backup data for 14 days    │
# │   Always enabled, cannot be disabled for VMs │
# └──────────────────────────────────────────────┘`
    },
    {
      title: "Azure Site Recovery",
      examTopic: "Configure Azure Site Recovery for Azure resources • Perform a failover to a secondary region",
      concepts: [
        "ASR replicates VMs to a secondary Azure region",
        "RPO (Recovery Point Objective) = max data loss tolerance",
        "RTO (Recovery Time Objective) = max downtime tolerance",
        "AZ-104 tests: test failover vs planned failover, reprotection"
      ],
      code: `# ── Azure Site Recovery ──────────────────────────
# Maps to: Implement backup and recovery

# ── Secondary Region Vault ───────────────────────
resource "azurerm_resource_group" "dr" {
  name     = "rg-dr-westus"
  location = "westus2"
}

resource "azurerm_recovery_services_vault" "dr" {
  name                = "rsv-dr-westus"
  location            = azurerm_resource_group.dr.location
  resource_group_name = azurerm_resource_group.dr.name
  sku                 = "Standard"
}

# ── Site Recovery Fabric (represents a region) ───
resource "azurerm_site_recovery_fabric" "primary" {
  name                = "fabric-eastus"
  resource_group_name = azurerm_resource_group.dr.name
  recovery_vault_name = azurerm_recovery_services_vault.dr.name
  location            = "eastus"   # Source region
}

resource "azurerm_site_recovery_fabric" "secondary" {
  name                = "fabric-westus"
  resource_group_name = azurerm_resource_group.dr.name
  recovery_vault_name = azurerm_recovery_services_vault.dr.name
  location            = "westus2"  # Target region
}

# ── Protection Container ─────────────────────────
resource "azurerm_site_recovery_protection_container" "primary" {
  name                 = "container-eastus"
  resource_group_name  = azurerm_resource_group.dr.name
  recovery_vault_name  = azurerm_recovery_services_vault.dr.name
  recovery_fabric_name = azurerm_site_recovery_fabric.primary.name
}

resource "azurerm_site_recovery_protection_container" "secondary" {
  name                 = "container-westus"
  resource_group_name  = azurerm_resource_group.dr.name
  recovery_vault_name  = azurerm_recovery_services_vault.dr.name
  recovery_fabric_name = azurerm_site_recovery_fabric.secondary.name
}

# ── Replication Policy ───────────────────────────
resource "azurerm_site_recovery_replication_policy" "policy" {
  name                                                 = "policy-24h-recovery"
  resource_group_name                                  = azurerm_resource_group.dr.name
  recovery_vault_name                                  = azurerm_recovery_services_vault.dr.name
  recovery_point_retention_in_minutes                  = 1440    # 24 hours
  application_consistent_snapshot_frequency_in_minutes = 240     # 4 hours
}

# ── Container Mapping ────────────────────────────
resource "azurerm_site_recovery_protection_container_mapping" "mapping" {
  name                                      = "mapping-east-to-west"
  resource_group_name                       = azurerm_resource_group.dr.name
  recovery_vault_name                       = azurerm_recovery_services_vault.dr.name
  recovery_fabric_name                      = azurerm_site_recovery_fabric.primary.name
  recovery_source_protection_container_name = azurerm_site_recovery_protection_container.primary.name
  recovery_target_protection_container_id   = azurerm_site_recovery_protection_container.secondary.id
  recovery_replication_policy_id            = azurerm_site_recovery_replication_policy.policy.id
}

# KEY EXAM CONCEPTS:
# ┌──────────────────────────────────────────────┐
# │ Failover Types:                              │
# │   Test failover   → Uses isolated network,   │
# │                     no production impact      │
# │   Planned failover→ No data loss, source off  │
# │   Failover        → Possible data loss,       │
# │                     used in actual disaster   │
# │                                              │
# │ After Failover:                              │
# │   1. Commit  → Confirm the failover          │
# │   2. Reprotect → Reverse replication back    │
# │   3. Failback → Return to primary region     │
# │                                              │
# │ RPO vs RTO:                                  │
# │   RPO = How much data can you lose?          │
# │   RTO = How long can you be down?            │
# └──────────────────────────────────────────────┘`
    },
  ],
};

const QUIZZES = {
  identity: [
    { q: "Which RBAC role allows managing resources but NOT granting access to others?", opts: ["Owner", "Contributor", "Reader", "User Access Administrator"], a: 1 },
    { q: "What is the maximum depth of a management group hierarchy (excluding root)?", opts: ["3 levels", "6 levels", "10 levels", "Unlimited"], a: 1 },
    { q: "Which Azure Policy effect will auto-remediate non-compliant resources?", opts: ["Deny", "Audit", "DeployIfNotExists", "Disabled"], a: 2 },
    { q: "A ReadOnly lock on a resource group will...", opts: ["Prevent deletion only", "Prevent modification and deletion", "Prevent moving resources", "Prevent tag changes only"], a: 1 },
    { q: "Which SAS type is the most secure for blob access?", opts: ["Account SAS", "Service SAS", "User Delegation SAS", "Ad-hoc SAS"], a: 2 },
  ],
  storage: [
    { q: "Which redundancy option provides read access to a secondary region?", opts: ["GRS", "ZRS", "RA-GRS", "LRS"], a: 2 },
    { q: "How long can rehydration from Archive tier take with Standard priority?", opts: ["Minutes", "Up to 1 hour", "Up to 15 hours", "Up to 24 hours"], a: 2 },
    { q: "What is the maximum number of stored access policies per container?", opts: ["1", "3", "5", "10"], a: 2 },
    { q: "Which tool is CLI-based for copying data to/from Azure Storage?", opts: ["Storage Explorer", "AzCopy", "Azure Data Factory", "Import/Export service"], a: 1 },
    { q: "Azure Files NFS 4.1 requires which storage account tier?", opts: ["Standard Hot", "Standard Cool", "Premium", "Any tier"], a: 2 },
  ],
  compute: [
    { q: "Which offers higher SLA: Availability Sets or Availability Zones?", opts: ["Availability Sets (99.99%)", "Availability Zones (99.99%)", "They are equal", "Neither has an SLA"], a: 1 },
    { q: "In ARM template deployment, which mode deletes resources not in the template?", opts: ["Incremental", "Complete", "Validate", "WhatIf"], a: 1 },
    { q: "Which Azure container service is NOT on the AZ-104 exam?", opts: ["ACI", "Container Apps", "AKS", "ACR"], a: 2 },
    { q: "App Service deployment slots require which minimum plan tier?", opts: ["Free", "Basic", "Standard", "Premium"], a: 2 },
    { q: "Which VMSS upgrade mode applies updates with rolling batches?", opts: ["Manual", "Automatic", "Rolling", "Blue-Green"], a: 2 },
  ],
  networking: [
    { q: "VNet peering is _____ by default.", opts: ["Transitive", "Non-transitive", "Encrypted", "Bidirectional"], a: 1 },
    { q: "What is the minimum subnet size for AzureBastionSubnet?", opts: ["/28", "/27", "/26", "/24"], a: 2 },
    { q: "NSG default rules start at which priority number?", opts: ["100", "1000", "4096", "65000"], a: 3 },
    { q: "Which provides a private IP for a PaaS service in your VNet?", opts: ["Service Endpoint", "Private Endpoint", "VNet Integration", "NAT Gateway"], a: 1 },
    { q: "Standard Load Balancer requires what on backend pool members?", opts: ["Public IPs", "NSGs", "Availability Sets", "Premium disks"], a: 1 },
  ],
  monitor: [
    { q: "What query language does Log Analytics use?", opts: ["SQL", "KQL (Kusto)", "GraphQL", "PowerShell"], a: 1 },
    { q: "Azure Monitor alert severity 0 represents:", opts: ["Verbose", "Information", "Warning", "Critical"], a: 3 },
    { q: "Recovery Services vault soft delete retains data for how many extra days?", opts: ["7 days", "14 days", "30 days", "90 days"], a: 1 },
    { q: "Which Site Recovery failover type uses an isolated network?", opts: ["Planned failover", "Failover", "Test failover", "Failback"], a: 2 },
    { q: "What does RPO measure in disaster recovery?", opts: ["Maximum downtime", "Maximum data loss", "Recovery speed", "Backup frequency"], a: 1 },
  ],
};

// ─── Styles ──────────────────────────────────────
const font = "'JetBrains Mono', 'Fira Code', 'SF Mono', monospace";
const fontSans = "'DM Sans', 'Segoe UI', system-ui, sans-serif";

const css = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

* { box-sizing: border-box; margin: 0; padding: 0; }

::-webkit-scrollbar { width: 6px; }
::-webkit-scrollbar-track { background: ${BG_DARK}; }
::-webkit-scrollbar-thumb { background: ${BORDER}; border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: #334155; }

body { font-family: ${fontSans}; background: ${BG_DARK}; color: ${TEXT}; }

.code-block {
  background: ${BG_CODE};
  border: 1px solid ${BORDER};
  border-radius: 10px;
  padding: 20px;
  overflow-x: auto;
  font-family: ${font};
  font-size: 12.5px;
  line-height: 1.7;
  color: #C9D1D9;
  white-space: pre;
  tab-size: 2;
  position: relative;
}
.code-block .kw { color: #FF7B72; }
.code-block .str { color: #A5D6FF; }
.code-block .cmt { color: #8B949E; font-style: italic; }
.code-block .fn { color: #D2A8FF; }
.code-block .var { color: #79C0FF; }
.code-block .num { color: #79C0FF; }
.code-block .type { color: #7EE787; }
.code-block .op { color: #FF7B72; }
.code-block .box { color: #58A6FF; }

@keyframes fadeUp { from { opacity:0; transform: translateY(12px); } to { opacity:1; transform: translateY(0); } }
@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.6; } }
`;

function highlightTF(code) {
  const lines = code.split('\n');
  return lines.map((line, i) => {
    let h = line
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/(#[^\n]*)/g, '<span class="cmt">$1</span>')
      .replace(/\b(resource|data|variable|output|provider|terraform|module|locals|dynamic)\b/g, '<span class="kw">$1</span>')
      .replace(/\b(required_providers|required_version|source|version)\b/g, '<span class="fn">$1</span>')
      .replace(/\b(string|number|bool|list|map|object|true|false|null)\b/g, '<span class="type">$1</span>')
      .replace(/\b(for_each|count|each|self|var|local)\b/g, '<span class="var">$1</span>')
      .replace(/"([^"]*?)"/g, '<span class="str">"$1"</span>')
      .replace(/\b(\d+)\b/g, '<span class="num">$1</span>')
      .replace(/(┌|┐|└|┘|│|├|┤|─|┬|┴|═|╔|╗|╚|╝|║)/g, '<span class="box">$1</span>');
    return h;
  }).join('\n');
}

// ─── Components ──────────────────────────────────
function ProgressRing({ pct, size = 52, color, stroke = 4 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={BORDER} strokeWidth={stroke} />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 0.6s ease' }} />
    </svg>
  );
}

function DomainCard({ domain, progress, onClick, isActive }) {
  const pct = progress || 0;
  return (
    <div onClick={onClick} style={{
      background: isActive ? `${domain.color}15` : BG_CARD,
      border: `1px solid ${isActive ? domain.color : BORDER}`,
      borderRadius: 14, padding: '18px 16px', cursor: 'pointer',
      transition: 'all 0.25s ease',
      position: 'relative', overflow: 'hidden',
    }}>
      {isActive && <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 3,
        background: domain.color
      }} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <ProgressRing pct={pct} color={domain.color} />
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: 18 }}>{domain.icon}</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14, color: TEXT, lineHeight: 1.3 }}>{domain.title}</div>
          <div style={{ fontSize: 12, color: TEXT_DIM, marginTop: 2 }}>{domain.weight} of exam</div>
        </div>
      </div>
      <div style={{ marginTop: 10, fontSize: 11, color: TEXT_DIM, display: 'flex', justifyContent: 'space-between' }}>
        <span>{domain.topics} labs</span>
        <span style={{ color: domain.color, fontWeight: 600 }}>{pct}%</span>
      </div>
    </div>
  );
}

function TabButton({ active, children, onClick, color }) {
  return (
    <button onClick={onClick} style={{
      padding: '8px 18px', borderRadius: 8, border: 'none', cursor: 'pointer',
      background: active ? `${color}20` : 'transparent',
      color: active ? color : TEXT_DIM,
      fontWeight: active ? 600 : 500, fontSize: 13,
      fontFamily: fontSans, transition: 'all 0.2s',
    }}>{children}</button>
  );
}

function CopyButton({ code }) {
  const [copied, setCopied] = useState(false);
  return (
    <button onClick={() => {
      navigator.clipboard?.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }} style={{
      position: 'absolute', top: 10, right: 10, padding: '5px 12px',
      background: copied ? '#16a34a' : '#21262d', border: `1px solid ${BORDER}`,
      borderRadius: 6, color: copied ? '#fff' : TEXT_DIM, fontSize: 11,
      cursor: 'pointer', fontFamily: fontSans, fontWeight: 500,
      transition: 'all 0.2s',
    }}>{copied ? '✓ Copied' : 'Copy'}</button>
  );
}

// ─── Main App ────────────────────────────────────
export default function AZ104TerraformLab() {
  const [activeDomain, setActiveDomain] = useState("identity");
  const [activeLab, setActiveLab] = useState(0);
  const [activeTab, setActiveTab] = useState("labs"); // labs | quiz
  const [progress, setProgress] = useState({});
  const [quizState, setQuizState] = useState({});
  const [viewed, setViewed] = useState({});
  const [showMobileNav, setShowMobileNav] = useState(false);

  // Load progress
  useEffect(() => {
    (async () => {
      try {
        const r = await window.storage.get('az104-progress');
        if (r?.value) setProgress(JSON.parse(r.value));
      } catch {}
      try {
        const r = await window.storage.get('az104-viewed');
        if (r?.value) setViewed(JSON.parse(r.value));
      } catch {}
      try {
        const r = await window.storage.get('az104-quiz');
        if (r?.value) setQuizState(JSON.parse(r.value));
      } catch {}
    })();
  }, []);

  const saveProgress = useCallback(async (p) => {
    try { await window.storage.set('az104-progress', JSON.stringify(p)); } catch {}
  }, []);

  const markViewed = useCallback(async (domainId, labIdx) => {
    const key = `${domainId}-${labIdx}`;
    if (viewed[key]) return;
    const nv = { ...viewed, [key]: true };
    setViewed(nv);
    try { await window.storage.set('az104-viewed', JSON.stringify(nv)); } catch {}
    // Recalculate domain progress
    const labs = LABS[domainId] || [];
    const total = labs.length;
    const done = labs.filter((_, i) => nv[`${domainId}-${i}`]).length;
    const np = { ...progress, [domainId]: Math.round((done / total) * 100) };
    setProgress(np);
    saveProgress(np);
  }, [viewed, progress, saveProgress]);

  const handleQuizAnswer = useCallback(async (domainId, qIdx, optIdx) => {
    const key = `${domainId}-${qIdx}`;
    if (quizState[key] !== undefined) return;
    const nq = { ...quizState, [key]: optIdx };
    setQuizState(nq);
    try { await window.storage.set('az104-quiz', JSON.stringify(nq)); } catch {}
  }, [quizState]);

  const resetProgress = useCallback(async () => {
    setProgress({}); setViewed({}); setQuizState({});
    try {
      await window.storage.delete('az104-progress');
      await window.storage.delete('az104-viewed');
      await window.storage.delete('az104-quiz');
    } catch {}
  }, []);

  const domain = DOMAINS.find(d => d.id === activeDomain);
  const labs = LABS[activeDomain] || [];
  const lab = labs[activeLab];
  const quizzes = QUIZZES[activeDomain] || [];

  // Mark lab as viewed on selection
  useEffect(() => {
    if (activeTab === "labs" && lab) {
      markViewed(activeDomain, activeLab);
    }
  }, [activeDomain, activeLab, activeTab]);

  const overallPct = Math.round(
    DOMAINS.reduce((s, d) => s + (progress[d.id] || 0), 0) / DOMAINS.length
  );

  const quizScore = quizzes.reduce((s, q, i) => {
    const k = `${activeDomain}-${i}`;
    return s + (quizState[k] === q.a ? 1 : 0);
  }, 0);
  const quizAttempted = quizzes.filter((_, i) => quizState[`${activeDomain}-${i}`] !== undefined).length;

  return (
    <div style={{ minHeight: '100vh', background: BG_DARK, fontFamily: fontSans }}>
      <style>{css}</style>

      {/* ─── Header ─────────────────────────────── */}
      <div style={{
        borderBottom: `1px solid ${BORDER}`, padding: '16px 24px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: `${BG_CARD}cc`, backdropFilter: 'blur(12px)',
        position: 'sticky', top: 0, zIndex: 20,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: `linear-gradient(135deg, ${ACCENT}, ${BLUE})`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 18, fontWeight: 700, color: '#000',
          }}>TF</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16, letterSpacing: -0.3 }}>AZ-104 × Terraform Lab</div>
            <div style={{ fontSize: 11, color: TEXT_DIM }}>Azure Administrator • Hands-on IaC Learning</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, color: TEXT_DIM }}>Overall</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: ACCENT }}>{overallPct}%</div>
          </div>
          <button onClick={resetProgress} style={{
            padding: '6px 12px', borderRadius: 6, border: `1px solid ${BORDER}`,
            background: 'transparent', color: TEXT_DIM, fontSize: 11, cursor: 'pointer',
            fontFamily: fontSans,
          }}>Reset</button>
          <button onClick={() => setShowMobileNav(!showMobileNav)} style={{
            display: 'none', padding: '6px 10px', borderRadius: 6, border: `1px solid ${BORDER}`,
            background: 'transparent', color: TEXT, fontSize: 16, cursor: 'pointer',
            '@media(maxWidth:900px)': { display: 'block' },
          }}>☰</button>
        </div>
      </div>

      {/* ─── Layout ─────────────────────────────── */}
      <div style={{ display: 'flex', minHeight: 'calc(100vh - 72px)' }}>

        {/* ─── Sidebar ────────────────────────── */}
        <div style={{
          width: 280, flexShrink: 0, borderRight: `1px solid ${BORDER}`,
          padding: 16, overflowY: 'auto', background: `${BG_CARD}80`,
        }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: TEXT_DIM, textTransform: 'uppercase',
            letterSpacing: 1, marginBottom: 12, padding: '0 4px' }}>Exam Domains</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {DOMAINS.map(d => (
              <DomainCard key={d.id} domain={d} progress={progress[d.id] || 0}
                isActive={activeDomain === d.id}
                onClick={() => { setActiveDomain(d.id); setActiveLab(0); setActiveTab("labs"); }} />
            ))}
          </div>

          <div style={{ marginTop: 24, padding: 14, borderRadius: 10, border: `1px solid ${BORDER}`,
            background: `${ACCENT}08` }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: ACCENT, marginBottom: 6 }}>💡 Study Tip</div>
            <div style={{ fontSize: 11, color: TEXT_DIM, lineHeight: 1.6 }}>
              Deploy each lab to a free Azure subscription. Use <code style={{
                background: '#1e293b', padding: '1px 5px', borderRadius: 4, fontSize: 10.5
              }}>terraform plan</code> first to understand what will be created before applying.
            </div>
          </div>
        </div>

        {/* ─── Main Content ───────────────────── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px 32px' }}>

          {/* Domain header */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <span style={{ fontSize: 28 }}>{domain.icon}</span>
              <h1 style={{ fontSize: 24, fontWeight: 700, color: TEXT, letterSpacing: -0.5 }}>{domain.title}</h1>
              <span style={{
                padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                background: `${domain.color}20`, color: domain.color,
              }}>{domain.weight}</span>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: `${BG_CARD}`, padding: 4,
            borderRadius: 10, border: `1px solid ${BORDER}`, width: 'fit-content' }}>
            <TabButton active={activeTab === "labs"} onClick={() => setActiveTab("labs")} color={domain.color}>
              📂 Terraform Labs ({labs.length})
            </TabButton>
            <TabButton active={activeTab === "quiz"} onClick={() => setActiveTab("quiz")} color={domain.color}>
              🧪 Quick Quiz ({quizzes.length})
            </TabButton>
          </div>

          {/* ─── Labs Tab ──────────────────────── */}
          {activeTab === "labs" && (
            <div style={{ animation: 'fadeUp 0.3s ease' }}>
              {/* Lab selector */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
                {labs.map((l, i) => (
                  <button key={i} onClick={() => setActiveLab(i)} style={{
                    padding: '8px 16px', borderRadius: 8, border: `1px solid ${activeLab === i ? domain.color : BORDER}`,
                    background: activeLab === i ? `${domain.color}18` : BG_CARD,
                    color: activeLab === i ? domain.color : TEXT_DIM,
                    fontSize: 12.5, fontWeight: 500, cursor: 'pointer', fontFamily: fontSans,
                    display: 'flex', alignItems: 'center', gap: 6,
                    transition: 'all 0.2s',
                  }}>
                    {viewed[`${activeDomain}-${i}`] && <span style={{ color: ACCENT, fontSize: 13 }}>✓</span>}
                    {l.title}
                  </button>
                ))}
              </div>

              {lab && (
                <div>
                  {/* Exam topic callout */}
                  <div style={{
                    padding: '14px 18px', borderRadius: 10, marginBottom: 16,
                    background: `${domain.color}08`, border: `1px solid ${domain.color}30`,
                  }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: domain.color, marginBottom: 4,
                      textTransform: 'uppercase', letterSpacing: 0.5 }}>AZ-104 Exam Topic</div>
                    <div style={{ fontSize: 13, color: TEXT, lineHeight: 1.5 }}>{lab.examTopic}</div>
                  </div>

                  {/* Key concepts */}
                  <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: TEXT_DIM, marginBottom: 10,
                      textTransform: 'uppercase', letterSpacing: 0.5 }}>Key Concepts</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 8 }}>
                      {lab.concepts.map((c, i) => (
                        <div key={i} style={{
                          padding: '10px 14px', borderRadius: 8, background: BG_CARD,
                          border: `1px solid ${BORDER}`, fontSize: 12, color: TEXT_DIM, lineHeight: 1.5,
                          display: 'flex', gap: 8, alignItems: 'flex-start',
                        }}>
                          <span style={{ color: domain.color, fontWeight: 700, flexShrink: 0 }}>→</span>
                          <span>{c}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Code block */}
                  <div style={{ position: 'relative' }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: TEXT_DIM, marginBottom: 8,
                      display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: domain.color }} />
                      main.tf
                    </div>
                    <div className="code-block" style={{ position: 'relative' }}>
                      <CopyButton code={lab.code} />
                      <div dangerouslySetInnerHTML={{ __html: highlightTF(lab.code) }} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── Quiz Tab ──────────────────────── */}
          {activeTab === "quiz" && (
            <div style={{ animation: 'fadeUp 0.3s ease' }}>
              {quizAttempted > 0 && (
                <div style={{
                  padding: '14px 18px', borderRadius: 10, marginBottom: 20,
                  background: BG_CARD, border: `1px solid ${BORDER}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}>
                  <div>
                    <span style={{ fontSize: 13, color: TEXT_DIM }}>Score: </span>
                    <span style={{ fontSize: 20, fontWeight: 700, color: quizScore/quizzes.length >= 0.8 ? ACCENT : quizScore/quizzes.length >= 0.6 ? AMBER : RED }}>
                      {quizScore}/{quizzes.length}
                    </span>
                    <span style={{ fontSize: 12, color: TEXT_DIM, marginLeft: 8 }}>
                      ({Math.round(quizScore/quizzes.length*100)}%)
                    </span>
                  </div>
                  {quizScore/quizzes.length >= 0.8
                    ? <span style={{ fontSize: 12, color: ACCENT, fontWeight: 600 }}>✓ Passing</span>
                    : <span style={{ fontSize: 12, color: AMBER }}>Keep studying!</span>
                  }
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {quizzes.map((q, qi) => {
                  const answered = quizState[`${activeDomain}-${qi}`];
                  const isCorrect = answered === q.a;
                  return (
                    <div key={qi} style={{
                      padding: 20, borderRadius: 12, background: BG_CARD,
                      border: `1px solid ${answered !== undefined ? (isCorrect ? `${ACCENT}40` : `${RED}40`) : BORDER}`,
                    }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: TEXT, marginBottom: 14, lineHeight: 1.5 }}>
                        <span style={{ color: domain.color, marginRight: 8 }}>Q{qi+1}</span>
                        {q.q}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {q.opts.map((opt, oi) => {
                          const selected = answered === oi;
                          const correct = oi === q.a;
                          const showResult = answered !== undefined;
                          let bg = BG_CODE;
                          let borderC = BORDER;
                          let textC = TEXT_DIM;
                          if (showResult && correct) { bg = `${ACCENT}15`; borderC = ACCENT; textC = ACCENT; }
                          else if (showResult && selected && !correct) { bg = `${RED}15`; borderC = RED; textC = RED; }
                          else if (!showResult) { bg = BG_CODE; borderC = BORDER; textC = TEXT; }

                          return (
                            <button key={oi} onClick={() => handleQuizAnswer(activeDomain, qi, oi)}
                              disabled={answered !== undefined}
                              style={{
                                padding: '10px 14px', borderRadius: 8, border: `1px solid ${borderC}`,
                                background: bg, color: textC, fontSize: 12.5, textAlign: 'left',
                                cursor: answered !== undefined ? 'default' : 'pointer',
                                fontFamily: fontSans, display: 'flex', alignItems: 'center', gap: 10,
                                transition: 'all 0.2s',
                                opacity: showResult && !correct && !selected ? 0.5 : 1,
                              }}>
                              <span style={{
                                width: 22, height: 22, borderRadius: 6, display: 'flex',
                                alignItems: 'center', justifyContent: 'center', fontSize: 11,
                                fontWeight: 600, flexShrink: 0,
                                background: showResult && correct ? ACCENT : showResult && selected ? RED : '#1e293b',
                                color: showResult && (correct || selected) ? '#000' : TEXT_DIM,
                              }}>
                                {showResult && correct ? '✓' : showResult && selected ? '✗' : String.fromCharCode(65 + oi)}
                              </span>
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
