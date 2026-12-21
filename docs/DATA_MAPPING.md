# Data Mapping & Safe Migration Plan (`docs/DATA_MAPPING.md`)

**Rule:** No non-public table in the existing Supabase database is read or modified without written Director approval.

## Table Classification
- **Public (No PII):** `visit_slots`, `bsat_sessions`, `kb_embeddings`, `ob_question_vectors`.
- **Reusable Reference:** `roles`, `id_counters` (rebuilt cleanly past verified real student IDs).
- **Operational (Approval Required Before Reading):** `profiles`, `user_roles`, `staff_auth`, `leads`, `lead_touchpoints`, `lead_audit`, `visits`, `bsat_registrations`, `admission_stage_events`, `otp_challenges`, `call_logs`, `login_audit`, `import_batches`, `lead_documents`, `payments`, `students`, `verification_reversals`, `wa_messages`, `wa_inbound`, `wa_opt_outs`, `conversations`, `conversation_messages`, `assistant_turns`, `daily_reports`, `student_guardians`, `hostel_events`, `records`, `ai_query_audit`, `counselling_guide_sessions`.

## 50-Student Excel Import Rules
- Preview + validation report run before any write.
- Flagged issues require Director confirmation before modification (campus/gender mismatch, `"Karmanghat"` campus entry, swapped father/mother names, Class XII SSC year `2026`, duplicate names).
- Old test students `BJC-2027-JEE-0001…0007` are never carried over. Dev/QA test IDs use `BJC-TEST-####` and are blocked in production.
- No real student workbooks, password files or `.env*` secrets are committed to GitHub.
