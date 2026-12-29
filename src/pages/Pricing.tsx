import { Link } from "react-router-dom";
import SEO from "../components/SEO";

export default function Pricing() {
  const pricingStructuredData = {
    "@context": "https://schema.org",
    "@type": "PriceSpecification",
    priceCurrency: "NGN",
    offers: [
      {
        "@type": "Offer",
        name: "Freemium Candidate Node",
        price: "0",
        priceCurrency: "NGN",
        description: "Build and preview your structured CV with 2 free PDF downloads.",
      },
      {
        "@type": "Offer",
        name: "Candidate Node",
        price: "2000",
        priceCurrency: "NGN",
        description: "Unlimited CV downloads, public talent link, and live application telemetry after the 2 free downloads.",
      },
      {
        "@type": "Offer",
        name: "AI Cover Letter Pro",
        price: "1000",
        priceCurrency: "NGN",
        description: "1 free cover letter download, then ₦1,000/month for unlimited job and student scholarship cover letters.",
      },
      {
        "@type": "Offer",
        name: "Editable .DOCX Export",
        price: "5000",
        priceCurrency: "NGN",
        description: "One-time unlock for editable Microsoft Word (.docx) downloads across CVs and Cover Letters.",
      },
      {
        "@type": "Offer",
        name: "Recruiter Search Node",
        price: "15000",
        priceCurrency: "NGN",
        description: "Unlimited candidate queries, sub-second latency, and direct outreach.",
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#070708] text-zinc-300 font-sans antialiased px-6 lg:px-16 pt-20 pb-32 w-full mx-auto">
      <SEO
        title="Platform Pricing | Free CV Builder, AI Cover Letters & Plans"
        description="Start free with 2 CV PDF downloads and 1 free AI Cover Letter download. Unlock unlimited Cover Letters for ₦1,000/mo, CV Builder for ₦2,000, and editable .DOCX exports for ₦5,000."
        canonicalPath="/pricing"
        jsonLd={pricingStructuredData}
      />

      <div className="border-b border-zinc-900 pb-8 mb-12 text-center">
        <h1 className="text-4xl md:text-5xl font-extrabold uppercase tracking-tight text-white mb-2">
          Platform Tiers
        </h1>
        <p className="text-zinc-500 font-mono text-xs uppercase tracking-widest">
          Simple pricing for CV builder, AI cover letters, editable .docx exports & recruiter search
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
        <div className="bg-[#0f0f12] border border-[#00E5FF]/40 p-8 flex flex-col justify-between relative">
          <div className="absolute -top-3 right-6 bg-[#00E5FF] text-black text-[9px] font-mono uppercase font-bold px-2 py-0.5">
            FREE TIER
          </div>
          <div>
            <span className="font-mono text-xs text-[#00E5FF] uppercase block mb-2">Applicants</span>
            <h2 className="text-2xl font-extrabold text-white uppercase mb-2">Freemium Node</h2>
            <p className="text-3xl font-extrabold text-[#00E5FF] font-mono mb-6">
              ₦0 <span className="text-xs font-normal text-zinc-500">/ free</span>
            </p>
            <ul className="space-y-3 font-mono text-xs text-white mb-8">
              <li>✓ Build & Preview Your CV Free</li>
              <li>✓ 2 Free CV PDF Downloads</li>
              <li>✓ 1 Free AI Cover Letter Download</li>
              <li>✓ AI-Assisted CV & Cover Letter Writing</li>
            </ul>
          </div>
          <Link
            to="/applicant/dashboard"
            className="w-full border border-[#00E5FF] cursor-pointer hover:bg-[#00E5FF] hover:text-black text-[#00E5FF] font-mono text-xs py-3 uppercase tracking-widest transition-colors text-center block"
          >
            Start Free
          </Link>
        </div>

        <div className="bg-[#0f0f12] border border-zinc-800 p-8 flex flex-col justify-between">
          <div>
            <span className="font-mono text-xs text-zinc-500 uppercase block mb-2">Applicants</span>
            <h2 className="text-2xl font-extrabold text-white uppercase mb-2">Candidate CV Node</h2>
            <p className="text-3xl font-extrabold text-[#00E5FF] font-mono mb-6">
              ₦2,000 <span className="text-xs font-normal text-zinc-500">/ one-time</span>
            </p>
            <ul className="space-y-3 font-mono text-xs text-white mb-8">
              <li>✓ Everything in Freemium</li>
              <li>✓ Unlimited CV PDF Downloads</li>
              <li>✓ Industry ATS & Academic CV Templates</li>
              <li>✓ Live Application Telemetry</li>
            </ul>
          </div>
          <Link
            to="/applicant/cv-builder"
            className="w-full border border-zinc-700 cursor-pointer hover:border-white text-white font-mono text-xs py-3 uppercase tracking-widest transition-colors text-center block"
          >
            Unlock Unlimited CV
          </Link>
        </div>

        <div className="bg-[#0f0f12] border border-[#39FF14]/40 p-8 flex flex-col justify-between relative">
          <div className="absolute -top-3 right-6 bg-[#39FF14] text-black text-[9px] font-mono uppercase font-bold px-2 py-0.5">
            JOB &amp; SCHOLARSHIP
          </div>
          <div>
            <span className="font-mono text-xs text-[#39FF14] uppercase block mb-2">Applicants &amp; Students</span>
            <h2 className="text-2xl font-extrabold text-white uppercase mb-2">AI Cover Letters</h2>
            <p className="text-3xl font-extrabold text-[#39FF14] font-mono mb-6">
              ₦1,000 <span className="text-xs font-normal text-zinc-500">/ month</span>
            </p>
            <ul className="space-y-3 font-mono text-xs text-white mb-8">
              <li>✓ 1st Cover Letter Download Free</li>
              <li>✓ Job Seeker Cover Letters</li>
              <li>✓ Student Scholarship Cover Letters</li>
              <li>✓ 100% Editable AI Drafts &amp; Unlimited PDF</li>
            </ul>
          </div>
          <Link
            to="/applicant/cover-letter"
            className="w-full border border-[#39FF14] cursor-pointer hover:bg-[#39FF14] hover:text-black text-[#39FF14] font-mono text-xs py-3 uppercase tracking-widest transition-colors text-center block"
          >
            Open Cover Letter Studio
          </Link>
        </div>

        <div className="bg-[#0f0f12] border border-zinc-700 p-8 flex flex-col justify-between">
          <div>
            <span className="font-mono text-xs text-[#00E5FF] uppercase block mb-2">Word Export</span>
            <h2 className="text-2xl font-extrabold text-white uppercase mb-2">Editable .DOCX Pack</h2>
            <p className="text-3xl font-extrabold text-white font-mono mb-6">
              ₦5,000 <span className="text-xs font-normal text-zinc-500">/ one-time</span>
            </p>
            <ul className="space-y-3 font-mono text-xs text-white mb-8">
              <li>✓ Download Editable .DOCX Word Files</li>
              <li>✓ Works for Both CVs &amp; Cover Letters</li>
              <li>✓ Clean Margins, Headings &amp; Bullet Styles</li>
              <li>✓ Permanent Account Export Access</li>
            </ul>
          </div>
          <Link
            to="/applicant/cover-letter"
            className="w-full border border-zinc-600 cursor-pointer hover:border-white text-white font-mono text-xs py-3 uppercase tracking-widest transition-colors text-center block"
          >
            Unlock .DOCX Export
          </Link>
        </div>

        <div className="bg-[#0f0f12] border-2 border-[#FF0055] p-8 flex flex-col justify-between relative">
          <div className="absolute -top-3 right-6 bg-[#FF0055] text-white text-[9px] font-mono uppercase font-bold px-2 py-0.5">
            POPULAR
          </div>
          <div>
            <span className="font-mono text-xs text-[#FF0055] uppercase block mb-2">Recruiters</span>
            <h2 className="text-2xl font-extrabold text-white uppercase mb-2">Search Node</h2>
            <p className="text-3xl font-extrabold text-[#FF0055] font-mono mb-6">
              ₦15,000 <span className="text-xs font-normal text-zinc-500">/ month</span>
            </p>
            <ul className="space-y-3 font-mono text-xs text-white mb-8">
              <li>✓ Unlimited Candidate Searches</li>
              <li>✓ Sub-Second Response Latency</li>
              <li>✓ Direct Candidate Outreach</li>
              <li>✓ Export Candidate Profiles</li>
            </ul>
          </div>
          <Link
            to="/recruiter/dashboard"
            className="w-full bg-[#FF0055] cursor-pointer hover:bg-[#ff1a66] text-white font-mono text-xs py-3 uppercase tracking-widest transition-colors text-center block"
          >
            Initialize Search
          </Link>
        </div>

        <div className="bg-[#0f0f12] border border-zinc-800 p-8 flex flex-col justify-between">
          <div>
            <span className="font-mono text-xs text-zinc-500 uppercase block mb-2">Enterprise</span>
            <h2 className="text-2xl font-extrabold text-white uppercase mb-2">Custom Infrastructure</h2>
            <p className="text-3xl font-extrabold text-white font-mono mb-6">Custom</p>
            <ul className="space-y-3 font-mono text-xs text-white mb-8">
              <li>✓ Dedicated API Endpoints</li>
              <li>✓ Dedicated Account Manager</li>
              <li>✓ Private Talent Network Setup</li>
              <li>✓ Custom NDPA DPA Agreements</li>
            </ul>
          </div>
          <a
            href="mailto:elreytechnologies@gmail.com"
            className="w-full border cursor-pointer border-zinc-700 hover:border-white text-white font-mono text-xs py-3 uppercase tracking-widest transition-colors text-center block"
          >
            Contact Sales
          </a>
        </div>
      </div>
    </div>
  );
}