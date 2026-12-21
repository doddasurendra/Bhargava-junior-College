import type { Metadata } from 'next';
import { PageHero, Section } from '@/components/ui';
import { college, fullAddress } from '@/content/college';

export const metadata: Metadata = {
  title: 'Privacy Policy, DPDP Consent & Refund Policy',
  description: 'Privacy, Digital Personal Data Protection Act 2023 (minors data protection) and fee refund policy for Bhargava Junior College.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <>
      <PageHero
        eyebrow="Policies & Governance"
        title="Privacy, DPDP Act 2023 & Refund Policy"
        intro={`How ${college.name} (${college.society}) protects visitor, parent and student information.`}
      />
      <Section eyebrow="Public Website" title="Zero Personal Data & Zero Logins on www">
        <div className="max-w-3xl space-y-6 text-sm leading-7 text-ink">
          <div className="card p-6">
            <h2 className="font-display text-xl text-heading">1. Separate Login Domain</h2>
            <p className="mt-2 text-muted">
              This public website does not store login sessions, passwords, authentication tokens or private student records. All logins, dashboards and admission forms operate separately on <strong>Bhargava Portal</strong> with host-only secure cookies.
            </p>
          </div>
          <div className="card p-6">
            <h2 className="font-display text-xl text-heading">2. DPDP Act 2023 &amp; Protection of Minors</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
              <li>Personal records of students under 18 require verifiable parental/guardian consent recorded before portal access is activated.</li>
              <li>We do <strong>not</strong> store raw Aadhaar numbers (only a verified yes/no flag where required for admissions verification).</li>
              <li>We do <strong>not</strong> store card, UPI or bank account numbers; online payments are processed exclusively through verified payment gateways.</li>
              <li>Data is used strictly for academic, safety, hostel/transport communication and admission purposes—never sold or shared with third-party advertisers.</li>
              <li>Access to sensitive tabs (medical, documents, fees) and all edits are recorded in immutable audit logs.</li>
            </ul>
          </div>
          <div className="card p-6">
            <h2 className="font-display text-xl text-heading">3. Refund Policy</h2>
            <p className="mt-2 text-muted">
              Any fee refund request must be submitted in writing to the Central Administration Office or through the parent Helpdesk inside Bhargava Portal. Refunds are reviewed by Accounts and approved by Management/Director strictly per the written fee terms issued at admission. Verified receipts are issued for every transaction.
            </p>
          </div>
          <div className="card p-6">
            <h2 className="font-display text-xl text-heading">4. Contact for Data Requests</h2>
            <p className="mt-2 text-muted">
              {college.name} · {college.society}<br />
              {fullAddress}<br />
              Email: <a href={`mailto:${college.email}`} className="underline">{college.email}</a> · Phone: <a href={`tel:${college.phones[0].tel}`} className="font-mono underline">{college.phones[0].display}</a>
            </p>
          </div>
        </div>
      </Section>
    </>
  );
}
