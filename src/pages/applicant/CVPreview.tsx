import { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import html2canvas from 'html2canvas-pro';
import jsPDF from 'jspdf';
import { FaLock, FaDownload, FaGraduationCap, FaBriefcase, FaFileWord, FaSpinner, FaMagic } from 'react-icons/fa';
import type { RootState } from '../../redux/store';
import { setResume } from '../../redux/slices/resumeSlice';
import Template01 from '../../templates/01';
import Template02 from '../../templates/02';
import type { ResumeData, EducationEntry, ExperienceEntry, ProjectEntry, ReferenceEntry, CvTemplateType } from '../../types/resume';
import api from '../../utils/api';
import SleekToast, { toast } from 'sleek-toast';

import CvPaywallModal, { type PaywallProductType } from '../../components/CvPaywallModal';

const CVPreview: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const resumeFromStore = useSelector((state: RootState) => state.resume.resume);

  const [backendResume, setBackendResume] = useState<ResumeData | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [hasPaidCv, setHasPaidCv] = useState<boolean | null>(null);
  const [hasPaidDocx, setHasPaidDocx] = useState<boolean>(false);
  const [freeDownloadsRemaining, setFreeDownloadsRemaining] = useState<number>(2);
  const [checkingDownload, setCheckingDownload] = useState(false);
  const [paywallType, setPaywallType] = useState<PaywallProductType | null>(null);

  const [selectedTemplate, setSelectedTemplate] = useState<CvTemplateType>(() => {
    const stored = localStorage.getItem('matchnexx_selected_cv_template') as CvTemplateType;
    return stored || (resumeFromStore?.templateType as CvTemplateType) || 'professional';
  });

  const printRef = useRef<HTMLDivElement>(null);

  const handleTemplateChange = (tmpl: CvTemplateType) => {
    setSelectedTemplate(tmpl);
    localStorage.setItem('matchnexx_selected_cv_template', tmpl);
  };

  useEffect(() => {
    const fetchUserCV = async () => {
      try {
        setLoading(true);
        const statusRes = (await api.payments.getCvStatus()) as {
          success?: boolean;
          data?: { hasPaidCv?: boolean; hasPaidDocx?: boolean; freeDownloadsRemaining?: number };
        };
        if (statusRes.success && statusRes.data) {
          setHasPaidCv(statusRes.data.hasPaidCv ?? false);
          setHasPaidDocx(statusRes.data.hasPaidDocx ?? false);
          setFreeDownloadsRemaining(statusRes.data.freeDownloadsRemaining ?? 0);
        } else {
          setHasPaidCv(false);
          setHasPaidDocx(false);
          setFreeDownloadsRemaining(0);
        }

        // Retrieve local academic extra fields if any
        let localAcademicData: Partial<ResumeData> = {};
        try {
          const raw = localStorage.getItem('matchnexx_academic_cv_data');
          if (raw) {
            localAcademicData = JSON.parse(raw);
          }
        } catch {
          // ignore
        }

        if (!resumeFromStore) {
          const res = (await api.cv.getMe()) as {
            success?: boolean;
            data?: {
              user?: { firstName?: string; lastName?: string; email?: string; state?: string; country?: string };
              cv?: { professionalSummary?: string; references?: ReferenceEntry[] };
              headline?: string;
              phone?: string;
              linkedin?: string;
              portfolio?: string;
              github?: string;
              twitter?: string;
              facebook?: string;
              summary?: string;
              educations?: Array<{ school?: string; field?: string; degree?: string; startYear?: string; endYear?: string }>;
              experiences?: Array<{ company?: string; role?: string; startDate?: string; endDate?: string; description?: string }>;
              projects?: Array<{ name?: string; description?: string; technologies?: string[]; link?: string }>;
              skills?: Array<string | { name: string }>;
              references?: ReferenceEntry[];
            };
          };
          if (res.success && res.data) {
            const applicantData = res.data;
            const user = applicantData.user || {};
            const cvData = applicantData.cv || {};

            const educations: EducationEntry[] = Array.isArray(applicantData.educations)
              ? applicantData.educations.map((edu) => ({
                institution: edu.school || '',
                department: edu.field || '',
                degree: edu.degree || '',
                startDate: edu.startYear || '',
                endDate: edu.endYear || '',
              }))
              : [];

            const experiences: ExperienceEntry[] = Array.isArray(applicantData.experiences)
              ? applicantData.experiences.map((exp) => ({
                company: exp.company || '',
                role: exp.role || '',
                startDate: exp.startDate || '',
                endDate: exp.endDate || '',
                isCurrent: !exp.endDate,
                description: exp.description || '',
              }))
              : [];

            const projects: ProjectEntry[] = Array.isArray(applicantData.projects)
              ? applicantData.projects.map((proj) => ({
                name: proj.name || '',
                description: proj.description || '',
                technologies: Array.isArray(proj.technologies) ? proj.technologies : [],
                link: proj.link || '',
              }))
              : [];

            const skillsList: string[] = Array.isArray(applicantData.skills)
              ? applicantData.skills.map((s) => (typeof s === 'string' ? s : s.name))
              : [];

            const references: ReferenceEntry[] = Array.isArray(applicantData.references)
              ? applicantData.references
              : cvData && Array.isArray(cvData.references)
                ? cvData.references
                : [];

            const assembledResume: ResumeData = {
              templateType: selectedTemplate,
              personalInfo: {
                firstName: user.firstName || '',
                lastName: user.lastName || '',
                position: applicantData.headline || (experiences.length > 0 ? experiences[0].role : ''),
                email: user.email || '',
                phone: applicantData.phone || '',
                address: `${user.state || ''}, ${user.country || ''}`.replace(/^,\s*/, ''),
              },
              links: {
                linkedIn: applicantData.linkedin || '',
                portfolio: applicantData.portfolio || '',
                github: applicantData.github || '',
                twitter: applicantData.twitter || '',
                facebook: applicantData.facebook || '',
              },
              skills: skillsList,
              educations,
              experiences,
              projects,
              references,
              professionalSummary: cvData.professionalSummary || applicantData.summary || '',
              ...localAcademicData,
            };

            setBackendResume(assembledResume);
            dispatch(setResume(assembledResume));
          }
        }
      } catch (err: unknown) {
        console.error('Failed to fetch user CV:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchUserCV();
  }, [resumeFromStore, dispatch, selectedTemplate]);

  // Intercept browser print while user has no paid access
  useEffect(() => {
    const handleBeforePrint = (e: Event) => {
      if (!hasPaidCv) {
        e.preventDefault();
        if (freeDownloadsRemaining <= 0) {
          setPaywallType('cv_builder');
        } else {
          toast.error(`Use the Download PDF button to use your free download (${freeDownloadsRemaining} left).`);
        }
      }
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    return () => window.removeEventListener('beforeprint', handleBeforePrint);
  }, [hasPaidCv, freeDownloadsRemaining]);

  // Merge stored academic data if present
  let localAcademicFields: Partial<ResumeData> = {};
  try {
    const raw = localStorage.getItem('matchnexx_academic_cv_data');
    if (raw) {
      localAcademicFields = JSON.parse(raw);
    }
  } catch {
    // ignore
  }

  const baseResume = resumeFromStore || backendResume;
  const effectiveResume: ResumeData | null = baseResume
    ? {
        ...baseResume,
        ...localAcademicFields,
        templateType: selectedTemplate,
      }
    : null;

  const handleDownloadPdf = async () => {
    if (!printRef.current || downloading) return;

    try {
      setDownloading(true);

      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const captureOptions = {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: 794,
        windowHeight: printRef.current.scrollHeight,
        scrollX: 0,
        scrollY: 0,
        foreignObjectRendering: false,
      };

      const canvas = await html2canvas(printRef.current, captureOptions);

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');

      const pageWidth = 210;
      const pageHeight = 297;
      const imgWidth = pageWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      const fileName =
        `${effectiveResume?.personalInfo?.firstName || ''}-${effectiveResume?.personalInfo?.lastName || 'resume'}`
          .replace(/^-|-$/g, '')
          .trim() || 'resume';
      pdf.save(`${fileName}-${selectedTemplate === 'academic' ? 'Academic' : 'Industry'}-CV.pdf`);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadClick = async () => {
    if (!hasPaidCv && freeDownloadsRemaining <= 0) {
      setPaywallType('cv_builder');
      return;
    }

    try {
      setCheckingDownload(true);
      const res = (await api.payments.consumeCvDownload(selectedTemplate)) as {
        success?: boolean;
        message?: string;
        data?: {
          allowed?: boolean;
          hasPaidCv?: boolean;
          requiresPayment?: boolean;
          freeDownloadsRemaining?: number;
        };
      };

      if (res?.success && res.data?.allowed) {
        const remaining = res.data.freeDownloadsRemaining ?? Math.max(0, freeDownloadsRemaining - 1);
        setFreeDownloadsRemaining(remaining);
        if (!res.data.hasPaidCv) {
          if (remaining === 0) {
            toast.success('Free download used. You have 0 free downloads left — pay ₦2,000 to download again.');
          } else {
            toast.success(`Free download started. ${remaining} free download${remaining === 1 ? '' : 's'} remaining.`);
          }
        }
        await handleDownloadPdf();
      } else if (res?.data?.requiresPayment || res?.data?.allowed === false) {
        setFreeDownloadsRemaining(0);
        setPaywallType('cv_builder');
      } else {
        toast.error(res?.message || 'Unable to verify download access.');
      }
    } catch (err: unknown) {
      const errorObj = err as { response?: { data?: { message?: string } }; message?: string };
      toast.error(
        errorObj?.response?.data?.message ||
        errorObj?.message ||
        'Unable to verify download access.'
      );
    } finally {
      setCheckingDownload(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!effectiveResume) return;
    if (!hasPaidDocx) {
      setPaywallType('docx_unlock');
      return;
    }

    try {
      setDownloadingDocx(true);
      const blob = await api.cv.exportDocx(effectiveResume as unknown as Record<string, unknown>);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const fileName =
        `${effectiveResume?.personalInfo?.firstName || ''}-${effectiveResume?.personalInfo?.lastName || 'resume'}`
          .replace(/^-|-$/g, '')
          .trim() || 'resume';
      a.href = url;
      a.download = `${fileName}-${selectedTemplate === 'academic' ? 'Academic' : 'Industry'}-CV.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Editable .docx CV downloaded!');
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 402) {
        setHasPaidDocx(false);
        setPaywallType('docx_unlock');
      } else {
        toast.error('Failed to export .docx CV.');
      }
    } finally {
      setDownloadingDocx(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-panel-bg dark:bg-cyber-dark">
        <p className="text-zinc-500 font-medium animate-pulse">Loading CV Preview...</p>
      </div>
    );
  }

  if (!effectiveResume) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-panel-bg dark:bg-cyber-dark px-4">
        <SleekToast />
        <div className="bg-white dark:bg-cyber-dark/80 lg:p-8 p-3 rounded-2xl shadow-lg border border-zinc-200 dark:border-zinc-800 text-center max-w-md">
          <p className="font-bold text-zinc-800 dark:text-zinc-200 text-lg mb-2">No CV Data Found</p>
          <p className="text-sm text-zinc-500 mb-6">Please create your CV first in the CV Builder.</p>
          <button
            onClick={() => navigate('/applicant/cv-builder')}
            className="px-6 py-2.5 bg-accent-pink text-white font-bold text-xs uppercase tracking-wider rounded-lg shadow hover:opacity-90 transition-opacity"
          >
            Go to CV Builder
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-cyber-dark text-zinc-800 dark:text-zinc-200 lg:py-8 py-2 px-4 print:bg-white print:p-0">
      <SleekToast />

      {/* CSS safeguard against unauthorized browser printing */}
      {!hasPaidCv && (
        <style>{`
          @media print {
            .resume-print-area {
              display: none !important;
            }
            body::before {
              content: "${
                freeDownloadsRemaining > 0
                  ? `Use the Download PDF button to export your CV (${freeDownloadsRemaining} free download${freeDownloadsRemaining === 1 ? '' : 's'} left).`
                  : 'You have used your 2 free downloads. Payment of ₦2,000 is required to continue downloading your CV.'
              }";
              display: block;
              font-family: sans-serif;
              font-size: 18px;
              text-align: center;
              padding: 40px;
              color: #ef4444;
            }
          }
        `}</style>
      )}

      {/* Paywall Modal overlay */}
      {paywallType === 'cv_builder' && (
        <CvPaywallModal
          paymentType="cv_builder"
          title={selectedTemplate === 'academic' ? "Unlock Your Academic & Research CV" : "Unlock Your Professional CV"}
          description={
            freeDownloadsRemaining > 0
              ? `You have ${freeDownloadsRemaining} free download${freeDownloadsRemaining === 1 ? '' : 's'} left. After that, pay a one-time fee of ₦2,000 to keep downloading your CV in high-resolution PDF format.`
              : "You have used your 2 free CV downloads. Pay a one-time fee of ₦2,000 to continue downloading your CV in high-resolution PDF format."
          }
          badgeText={
            freeDownloadsRemaining > 0
              ? `${freeDownloadsRemaining} FREE DOWNLOAD${freeDownloadsRemaining === 1 ? '' : 'S'} REMAINING`
              : "2 FREE DOWNLOADS USED • ₦2,000 TO CONTINUE"
          }
          buttonText={
            freeDownloadsRemaining > 0
              ? "Pay ₦2,000 for Unlimited Downloads →"
              : "Pay ₦2,000 to Continue Downloading →"
          }
          onClose={() => setPaywallType(null)}
          onSuccess={() => {
            setHasPaidCv(true);
            setFreeDownloadsRemaining(0);
            setPaywallType(null);
          }}
        />
      )}

      {paywallType === 'docx_unlock' && (
        <CvPaywallModal
          paymentType="docx_unlock"
          onClose={() => setPaywallType(null)}
          onSuccess={() => {
            setHasPaidDocx(true);
            setPaywallType(null);
          }}
        />
      )}

      {/* Top Action Bar */}
      <div className="w-full max-w-5xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-4 mb-6 print:hidden">
        <div className="flex items-center gap-4 self-start lg:self-auto">
          <button
            onClick={() => navigate('/applicant/cv-builder')}
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-white hover:text-accent-pink transition-colors cursor-pointer"
          >
            ← Back to Builder
          </button>

          <button
            type="button"
            onClick={() => navigate('/applicant/cover-letter')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-pink/10 border border-accent-pink/40 text-accent-pink hover:bg-accent-pink/20 text-[11px] font-mono uppercase font-bold transition-colors cursor-pointer"
          >
            <FaMagic className="w-3 h-3" />
            <span>Write Cover Letter</span>
          </button>
        </div>

        {/* Template Switcher Tabs */}
        <div className="flex items-center bg-zinc-200 dark:bg-panel-bg p-1 rounded-xl border border-zinc-300 dark:border-panel-border text-xs font-semibold">
          <button
            type="button"
            onClick={() => handleTemplateChange('professional')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all cursor-pointer ${
              selectedTemplate === 'professional'
                ? 'bg-accent-cyan text-black shadow-md font-bold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-white'
            }`}
          >
            <FaBriefcase className="w-3.5 h-3.5" />
            <span>Template 01: Modern ATS</span>
          </button>

          <button
            type="button"
            onClick={() => handleTemplateChange('academic')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all cursor-pointer ${
              selectedTemplate === 'academic'
                ? 'bg-accent-cyan text-black shadow-md font-bold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-white'
            }`}
          >
            <FaGraduationCap className="w-4 h-4" />
            <span>Template 02: Academic & Research</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-end lg:self-auto">
          <button
            onClick={handleDownloadClick}
            disabled={downloading || checkingDownload}
            className="px-4 py-2.5 bg-gradient-to-r from-accent-cyan to-blue-600 text-white font-bold text-xs uppercase tracking-widest rounded-lg shadow-md hover:shadow-lg transition-all disabled:opacity-60 flex items-center gap-2 cursor-pointer"
          >
            {downloading ? (
              'Generating...'
            ) : checkingDownload ? (
              'Checking...'
            ) : hasPaidCv ? (
              <>
                <FaDownload className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </>
            ) : freeDownloadsRemaining > 0 ? (
              <>
                <FaDownload className="w-3.5 h-3.5" />
                <span>
                  Download PDF ({freeDownloadsRemaining} free)
                </span>
              </>
            ) : (
              <>
                <FaLock className="w-3.5 h-3.5" />
                <span>Unlock PDF (₦2,000)</span>
              </>
            )}
          </button>

          <button
            onClick={handleDownloadDocx}
            disabled={downloadingDocx}
            className="px-4 py-2.5 bg-zinc-900 border border-accent-pink/60 hover:bg-accent-pink/15 text-white font-bold text-xs uppercase tracking-widest rounded-lg shadow-md transition-all disabled:opacity-60 flex items-center gap-2 cursor-pointer"
          >
            {downloadingDocx ? (
              <>
                <FaSpinner className="animate-spin w-3.5 h-3.5" />
                <span>Building .DOCX...</span>
              </>
            ) : hasPaidDocx ? (
              <>
                <FaFileWord className="w-3.5 h-3.5 text-accent-cyan" />
                <span>Download .DOCX</span>
              </>
            ) : (
              <>
                <FaLock className="w-3.5 h-3.5 text-accent-pink" />
                <span>Download .DOCX (₦5,000)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Printable Area */}
      <div className="resume-print-area w-full max-w-4xl mx-auto" ref={printRef}>
        {selectedTemplate === 'academic' ? (
          <Template02 resume={effectiveResume} />
        ) : (
          <Template01 resume={effectiveResume} />
        )}
      </div>
    </div>
  );
};

export default CVPreview;
