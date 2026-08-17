# Enterprise Network Threat Intelligence Platform (ENTIP)

An end-to-end, AI-powered Security Operations Center (SOC) and MLOps platform designed to detect, classify, explain, and monitor network intrusions in real time. ENTIP integrates client-side machine learning inference based on the NSL-KDD standard, SHAP feature explainability, automated alert triage, and Population Stability Index (PSI) model drift detection with Supabase persistence.

---

## Key Features

* **Real-Time ML Intrusion Detection:** Multi-class classification identifying 5 traffic profiles (`normal`, `dos`, `probing`, `r2l`, `u2r`) with calibrated Softmax probabilities and anomaly scoring.
* **Explainable AI (XAI) with SHAP:** Provides exact feature-level attribution weights (e.g., `src_bytes`, `count`, `root_shell`, `serror_rate`) for every classified threat event.
* **Flexible Ingestion Pipeline:** Ingests live synthetic streams, custom CSV files (NSL-KDD format), and raw JSON payloads.
* **MLOps Drift Detection:** Continuously monitors data drift using Population Stability Index (PSI) calculations against baseline traffic distributions, triggering automated alerts when $\text{PSI} > 0.20$.
* **Automated SOC Alert Triage:** Automatically escalates high-risk and critical anomalies (`dos`, `r2l`, `u2r`) to incident triage with assignment and status lifecycle tracking.
* **Forensic Audit Logging & Monitoring:** Complete immutable activity ledger tracking ingestion batches and status modifications alongside real-time service health checks.
* **Cloud-Native Backend:** Powered by PostgreSQL on Supabase with granular Row-Level Security (RLS) policies and triggers.

---

## Attack Classification Taxonomy

| Attack Class | Description | Primary Feature Indicators (SHAP) | Assigned Severity |
| :--- | :--- | :--- | :--- |
| **`normal`** | Legitimate host-to-host and client-server traffic | Low `serror_rate`, standard connection durations | `low` |
| **`dos`** | Denial of Service (e.g., SYN flood, Smurf, Neptune) | High `count`, elevated `serror_rate`, SYN errors | `high` |
| **`probing`** | Reconnaissance & Port Scanning (e.g., Nmap, Satan) | High `diff_srv_rate`, `rerror_rate`, multi-service access | `medium` |
| **`r2l`** | Remote to Local Exploitation (e.g., Brute force, Guess pass) | `num_failed_logins`, unauthorized access attempts | `critical` |
| **`u2r`** | User to Root Privilege Escalation (e.g., Buffer overflow) | `root_shell`, `num_root`, elevated shell commands | `critical` |

---

## MLOps Drift Detection (PSI Mathematics)

The platform evaluates data distribution shifts using the Population Stability Index:

$$\text{PSI} = \sum_{i=1}^{k} \left( \text{Actual}_i\% - \text{Expected}_i\% \right) \times \ln\left(\frac{\text{Actual}_i\%}{\text{Expected}_i\%}\right)$$

* $\mathbf{\text{PSI} < 0.10}$: **Stable** — No significant distribution shift.
* $\mathbf{0.10 \le \text{PSI} \le 0.20}$: **Moderate Drift** — Warning threshold flagged.
* $\mathbf{\text{PSI} > 0.20}$: **Significant Drift** — Model retraining triggered.

---

## Tech Stack

* **Frontend:** React 18, TypeScript, Vite, Tailwind CSS
* **Visualization & Icons:** Recharts, Lucide React
* **Backend & Database:** Supabase (PostgreSQL, Row-Level Security, Database Triggers)
* **ML & Inference:** Embedded TypeScript Inference Engine, Softmax Normalization, SHAP Attribution Engine

---

## Architecture & Data Flow

```text```
[Network Traffic / CSV / Synthetic / JSON]
                     │
                     ▼
        [Data Ingestion Pipeline]
                     │
                     ▼
      [ML Inference & SHAP Engine]
         ├── Multi-Class Classification (Softmax)
         ├── Anomaly Scoring
         └── Feature Attribution Weights
                     │
                     ▼
    ┌────────────────┬────────────────┐
    │                │                │
    ▼                ▼                ▼
[Supabase DB]   [Alert Triage]   [Drift Engine]
 threat_events   SOC lifecycle    Live PSI score
 predictions     assignments      vs. baseline


 Project Structure

├── src/
│   ├── components/       # Shared UI primitives (Headers, Badges, Tables, Spinners)
│   ├── context/          # Authentication & Application state providers
│   ├── lib/              # Supabase client config & audit helpers
│   ├── pages/            # Application views:
│   │   ├── Dashboard.tsx        # SOC overview, KPI metrics & distributions
│   │   ├── DataIngestion.tsx    # Multi-format ingestion pipeline & batch inference
│   │   ├── ThreatEvents.tsx     # Raw threat events log & payload viewer
│   │   ├── Predictions.tsx      # ML inference results & confidence matrix
│   │   ├── Alerts.tsx           # Incident triage & assignment lifecycle
│   │   ├── DriftDetection.tsx   # Live PSI trend charts & drift logs
│   │   ├── ModelRegistry.tsx    # ML model versioning & metadata
│   │   ├── AuditLogs.tsx        # Immutable security action trail
│   │   └── Monitoring.tsx       # System health & API latency monitoring
│   ├── services/         # ML inference core (ml-engine.ts)
│   └── types/            # TypeScript interfaces for DB entities and ML schemas
├── supabase/
│   └── migrations/       # PostgreSQL schema DDL, RLS policies, and triggers
├── package.json
└── vite.config.ts

Getting Started
  Prerequisites
    *Node.js (v18.0.0 or higher)
    *npm or yarn
    *Supabase account (free tier or local Docker instance)

Installation
  Clone the repository:
  Bash
  git clone [https://github.com/Kavi-n-alt/enterprise-network-threat-intelligence.git](https://github.com/Kavi-n-alt/enterprise-network-threat-intelligence.git)
  cd enterprise-network-threat-intelligence
  
Install dependencies:
 Bash
   npm install
Configure Environment Variables:
  Create a .env file in the root directory:
  Code snippet
  VITE_SUPABASE_URL=[https://your-supabase-project-id.supabase.co](https://your-supabase-project-id.supabase.co)
  VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
Initialize Database Schema:
Apply the migrations from supabase/migrations/0001_initial_schema.sql and supabase/migrations/0002_welcome_notification.sql inside the Supabase SQL Editor

Start the Development Server:
Bash
npm run dev
Open http://localhost:5173 in your browser.

Sample Test Payload (CSV)Paste this sample into Data Ingestion $\rightarrow$ CSV Paste to test the entire pipeline:

Code snippet
duration,protocol_type,service,flag,src_bytes,dst_bytes,land,wrong_fragment,urgent,hot,num_failed_logins,num_compromised,root_shell,su_attempted,num_root,num_file_creations,num_shells,num_access_files,num_outbound_cmds,is_host_login,count,srv_count,serror_rate,rerror_rate,same_srv_rate,diff_srv_rate,dst_host_count,dst_host_srv_count
1,tcp,smtp,SF,1020,450,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,2,0.0,0.0,1.0,0.0,8,12
0,icmp,eco_i,SF,1032,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,512,512,0.0,0.0,1.0,0.0,255,255
10,tcp,ssh,SF,600,1500,0,0,0,4,6,0,0,0,0,0,0,0,0,0,5,5,0.0,0.0,1.0,0.0,20,20
35,tcp,telnet,SF,1800,12000,0,0,0,1,0,1,1,1,3,4,1,0,0,0,1,1,0.0,0.0,1.0,0.0,4,4

License

This project is licensed under the MIT License — see the LICENSE file for details.
 
