import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import html2canvas from 'html2canvas-pro';
import jsPDF from 'jspdf';
import SleekToast, { toast } from 'sleek-toast';
import {
  FaBriefcase,
  FaGraduationCap,
  FaMagic,
  FaSpinner,
  FaDownload,
  FaFileWord,
  FaSave,
  FaTrash,
  FaUndo,
  FaLock,
  FaCheckCircle,
  FaEye,
  FaEdit,
  FaPlus,
  FaSyncAlt,
} from 'react-icons/fa';
import type { RootState } from '../../redux/store';
import api from '../../utils/api';
import CvPaywallModal, { type PaywallProductType } from '../../components/CvPaywallModal';

type CoverLetterCategory = 'job' | 'scholarship';

interface SavedCoverLetter {
  id: string;
  category: CoverLetterCategory;
  title: string;
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  senderAddress?: string;
  recipientName?: string;
  recipientTitle?: string;
  organization?: string;
  targetRoleOrProgram?: string;
  contextInput?: string;
  tone?: string;
  subjectLine?: string;
  content: string;
  metadata?: Record<string, unknown>;
  updatedAt?: string;
}

interface CoverLetterStatus {
  hasActiveCoverLetterPlan: boolean;
  coverLetterPaidUntil: string | null;
  freeDownloadsUsed: number;
  freeDownloadsRemaining: number;
  freeDownloadLimit: number;
  monthlyAmount: number;
  hasPaidDocx: boolean;
  docxAmount: number;
}

export default function CoverLetterStudio() {
  const navigate = useNavigate();
  const userFromStore = useSelector((state: RootState) => state.user.user);

  const [category, setCategory] = useState<CoverLetterCategory>('job');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [savedLetters, setSavedLetters] = useState<SavedCoverLetter[]>([]);

  // Form & editable document state
  const [title, setTitle] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [senderAddress, setSenderAddress] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientTitle, setRecipientTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [targetRoleOrProgram, setTargetRoleOrProgram] = useState('');
  const [contextInput, setContextInput] = useState('');
  const [tone, setTone] = useState('Professional & Confident');

  // Extra scholarship / CV context fields
  const [academicBackground, setAcademicBackground] = useState('');
  const [researchInterests, setResearchInterests] = useState('');
  const [keyAchievements, setKeyAchievements] = useState('');
  const [skillsList, setSkillsList] = useState<string[]>([]);
  const [experienceSummary, setExperienceSummary] = useState('');
  const [educationSummary, setEducationSummary] = useState('');

  // Generated / editable output
  const [subjectLine, setSubjectLine] = useState('');
  const [content, setContent] = useState('');
  const [previousContent, setPreviousContent] = useState<string | null>(null);
  const [refineInstruction, setRefineInstruction] = useState('');
  const [viewMode, setViewMode] = useState<'split' | 'preview'>('split');

  // UI & payment state
  const [generating, setGenerating] = useState(false);
  const [improving, setImproving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [syncingCv, setSyncingCv] = useState(false);

  const [statusInfo, setStatusInfo] = useState<CoverLetterStatus>({
    hasActiveCoverLetterPlan: false,
    coverLetterPaidUntil: null,
    freeDownloadsUsed: 0,
    freeDownloadsRemaining: 1,
    freeDownloadLimit: 1,
    monthlyAmount: 1000,
    hasPaidDocx: false,
    docxAmount: 5000,
  });

  const [paywallType, setPaywallType] = useState<PaywallProductType | null>(null);

  const printRef = useRef<HTMLDivElement>(null);

  const loadStatusAndLetters = async () => {
    try {
      const [statusRes, listRes] = await Promise.all([
        api.payments.getCoverLetterStatus() as Promise<{
          success?: boolean;
          data?: CoverLetterStatus;
        }>,
        api.coverLetters.list() as Promise<{
          success?: boolean;
          data?: SavedCoverLetter[];
        }>,
      ]);

      if (statusRes?.success && statusRes.data) {
        setStatusInfo(statusRes.data);
      }
      if (listRes?.success && Array.isArray(listRes.data)) {
        setSavedLetters(listRes.data);
      }
    } catch (err) {
      console.error('Failed to load cover letter studio state:', err);
    }
  };

  const syncFromCvAndProfile = async (notify = false) => {
    try {
      setSyncingCv(true);
      const res = (await api.cv.getMe()) as {
        success?: boolean;
        data?: {
          user?: {
            firstName?: string;
            lastName?: string;
            email?: string;
            state?: string;
            country?: string;
          };
          phone?: string;
          location?: string;
          experiences?: Array<{
            role?: string;
            company?: string;
            description?: string;
          }>;
          educations?: Array<{
            school?: string;
            degree?: string;
            field?: string;
            startYear?: string;
            endYear?: string;
          }>;
          skills?: Array<string | { name?: string }>;
        };
      };

      if (res?.success && res.data) {
        const applicant = res.data;
        const u = applicant.user || userFromStore || {};
        const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
        const addr =
          applicant.location ||
          `${u.state || ''}, ${u.country || ''}`.replace(/^,\s*|,\s*$/g, '');

        setSenderName((prev) => prev || fullName);
        setSenderEmail((prev) => prev || u.email || '');
        setSenderPhone((prev) => prev || applicant.phone || '');
        setSenderAddress((prev) => prev || addr);

        if (Array.isArray(applicant.skills) && applicant.skills.length > 0) {
          setSkillsList(
            applicant.skills
              .map((s) => (typeof s === 'string' ? s : s.name || ''))
              .filter(Boolean)
          );
        }

        if (Array.isArray(applicant.experiences) && applicant.experiences.length > 0) {
          const expStr = applicant.experiences
            .slice(0, 3)
            .map(
              (e) =>
                `${e.role || 'Role'} at ${e.company || 'Company'}${e.description ? ` (${e.description.slice(0, 140)})` : ''
                }`
            )
            .join('; ');
          setExperienceSummary(expStr);
          setKeyAchievements((prev) => prev || expStr);
        }

        if (Array.isArray(applicant.educations) && applicant.educations.length > 0) {
          const eduStr = applicant.educations
            .map((ed) =>
              `${ed.degree || ''} ${ed.field ? `in ${ed.field}` : ''} from ${ed.school || 'Institution'
                } (${ed.startYear || ''}${ed.endYear ? `–${ed.endYear}` : ''})`.trim()
            )
            .join('; ');
          setEducationSummary(eduStr);
          setAcademicBackground((prev) => prev || eduStr);
        }

        if (notify) {
          toast.success('Profile and CV details synced into Cover Letter context!');
        }
      }
    } catch (err) {
      console.error('Failed to sync CV details:', err);
    } finally {
      setSyncingCv(false);
    }
  };

  useEffect(() => {
    loadStatusAndLetters();
    syncFromCvAndProfile(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCategorySwitch = (nextCat: CoverLetterCategory) => {
    setCategory(nextCat);
    setTone(
      nextCat === 'scholarship' ? 'Academic & Persuasive' : 'Professional & Confident'
    );
    if (!recipientName.trim() || recipientName === 'Hiring Manager' || recipientName === 'Scholarship Selection Committee') {
      setRecipientName(
        nextCat === 'scholarship'
          ? 'Scholarship Selection Committee'
          : 'Hiring Manager'
      );
    }
  };

  const handleNewDraft = () => {
    setActiveId(null);
    setTitle('');
    setOrganization('');
    setTargetRoleOrProgram('');
    setContextInput('');
    setSubjectLine('');
    setContent('');
    setPreviousContent(null);
    toast.info('Started a fresh cover letter draft.');
  };

  const handleSelectSaved = (item: SavedCoverLetter) => {
    setActiveId(item.id);
    setCategory(item.category === 'scholarship' ? 'scholarship' : 'job');
    setTitle(item.title || '');
    setSenderName(item.senderName || '');
    setSenderEmail(item.senderEmail || '');
    setSenderPhone(item.senderPhone || '');
    setSenderAddress(item.senderAddress || '');
    setRecipientName(item.recipientName || '');
    setRecipientTitle(item.recipientTitle || '');
    setOrganization(item.organization || '');
    setTargetRoleOrProgram(item.targetRoleOrProgram || '');
    setContextInput(item.contextInput || '');
    setTone(item.tone || 'Professional & Confident');
    setSubjectLine(item.subjectLine || '');
    setContent(item.content || '');
    setPreviousContent(null);
    const meta = (item.metadata || {}) as Record<string, string>;
    if (meta.academicBackground) setAcademicBackground(meta.academicBackground);
    if (meta.researchInterests) setResearchInterests(meta.researchInterests);
    if (meta.keyAchievements) setKeyAchievements(meta.keyAchievements);
  };

  const handleGenerateAI = async () => {
    if (!organization.trim() && !targetRoleOrProgram.trim()) {
      toast.error(
        category === 'scholarship'
          ? 'Please enter the Scholarship / Program name or University.'
          : 'Please enter the Target Job Role or Company name.'
      );
      return;
    }

    try {
      setGenerating(true);
      const res = (await api.coverLetters.generate({
        category,
        applicantName: senderName || 'Applicant',
        recipientName:
          recipientName ||
          (category === 'scholarship'
            ? 'Scholarship Selection Committee'
            : 'Hiring Manager'),
        recipientTitle,
        organization: organization.trim(),
        targetRoleOrProgram: targetRoleOrProgram.trim(),
        contextInput,
        tone,
        skills: skillsList,
        experienceSummary,
        educationSummary,
        academicBackground,
        researchInterests,
        keyAchievements,
      })) as {
        success?: boolean;
        message?: string;
        data?: { subjectLine?: string; content?: string };
      };

      if (res?.success && res.data?.content) {
        if (content.trim()) {
          setPreviousContent(content);
        }
        setSubjectLine(res.data.subjectLine || '');
        setContent(res.data.content);
        if (!title.trim()) {
          setTitle(
            [organization.trim(), targetRoleOrProgram.trim()]
              .filter(Boolean)
              .join(' – ')
          );
        }
        toast.success('Cover letter generated! You can edit any part directly.');
      } else {
        toast.error(res?.message || 'Could not generate cover letter.');
      }
    } catch (err) {
      console.error('AI generate error:', err);
      toast.error('Failed to generate cover letter.');
    } finally {
      setGenerating(false);
    }
  };

  const handleImproveAI = async () => {
    if (!content.trim()) {
      toast.error('Generate or write a cover letter draft first.');
      return;
    }

    try {
      setImproving(true);
      const res = (await api.coverLetters.improve({
        category,
        currentContent: content,
        instruction: refineInstruction.trim() || undefined,
        targetRoleOrProgram,
        organization,
      })) as { success?: boolean; data?: string; message?: string };

      if (res?.success && res.data) {
        setPreviousContent(content);
        setContent(res.data);
        toast.success('Cover letter enhanced! Everything remains editable.');
      } else {
        toast.error(res?.message || 'Could not refine cover letter.');
      }
    } catch (err) {
      console.error('AI improve error:', err);
      toast.error('Failed to polish cover letter.');
    } finally {
      setImproving(false);
    }
  };

  const handleRevertContent = () => {
    if (previousContent !== null) {
      setContent(previousContent);
      setPreviousContent(null);
      toast.info('Reverted to previous draft.');
    }
  };

  const handleSave = async () => {
    if (!senderName.trim()) {
      toast.error('Your full name is required.');
      return;
    }
    if (!content.trim()) {
      toast.error('Cover letter body cannot be empty.');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        category,
        title:
          title.trim() ||
          [organization, targetRoleOrProgram].filter(Boolean).join(' – ') ||
          (category === 'scholarship' ? 'Scholarship Cover Letter' : 'Job Cover Letter'),
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim(),
        senderPhone: senderPhone.trim(),
        senderAddress: senderAddress.trim(),
        recipientName: recipientName.trim(),
        recipientTitle: recipientTitle.trim(),
        organization: organization.trim(),
        targetRoleOrProgram: targetRoleOrProgram.trim(),
        contextInput,
        tone,
        subjectLine: subjectLine.trim(),
        content,
        metadata: {
          academicBackground,
          researchInterests,
          keyAchievements,
        },
      };

      if (activeId) {
        const res = (await api.coverLetters.update(activeId, payload)) as {
          success?: boolean;
          data?: SavedCoverLetter;
          message?: string;
        };
        if (res?.success && res.data) {
          setSavedLetters((prev) =>
            prev.map((item) => (item.id === activeId ? res.data! : item))
          );
          toast.success('Cover letter changes saved!');
        } else {
          toast.error(res?.message || 'Failed to save changes.');
        }
      } else {
        const res = (await api.coverLetters.create(payload)) as {
          success?: boolean;
          data?: SavedCoverLetter;
          message?: string;
        };
        if (res?.success && res.data) {
          setActiveId(res.data.id);
          setSavedLetters((prev) => [res.data!, ...prev]);
          toast.success('Cover letter saved to your library!');
        } else {
          toast.error(res?.message || 'Failed to save cover letter.');
        }
      }
    } catch (err) {
      console.error('Save cover letter error:', err);
      toast.error('Failed to save cover letter.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = (await api.coverLetters.delete(id)) as { success?: boolean };
      if (res?.success) {
        setSavedLetters((prev) => prev.filter((item) => item.id !== id));
        if (activeId === id) {
          setActiveId(null);
        }
        toast.success('Cover letter deleted.');
      }
    } catch {
      toast.error('Failed to delete cover letter.');
    }
  };

  const captureLetterAsPdf = async () => {
    if (!printRef.current) return;
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const canvas = await html2canvas(printRef.current, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      windowWidth: 794,
      windowHeight: printRef.current.scrollHeight,
      scrollX: 0,
      scrollY: 0,
    });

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

    const safeSlug = (senderName || 'Cover-Letter')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '');
    pdf.save(
      `${safeSlug}-${category === 'scholarship' ? 'Scholarship' : 'Job'}-Cover-Letter.pdf`
    );
  };

  const handleDownloadPdf = async () => {
    if (!content.trim()) {
      toast.error('Please generate or write your cover letter first.');
      return;
    }

    if (
      !statusInfo.hasActiveCoverLetterPlan &&
      statusInfo.freeDownloadsRemaining <= 0
    ) {
      setPaywallType('cover_letter_monthly');
      return;
    }

    try {
      setDownloadingPdf(true);
      const res = (await api.payments.consumeCoverLetterDownload({
        category,
        documentId: activeId || undefined,
      })) as {
        success?: boolean;
        message?: string;
        data?: {
          allowed?: boolean;
          requiresPayment?: boolean;
          freeDownloadsRemaining?: number;
          hasActiveCoverLetterPlan?: boolean;
        };
      };

      if (res?.success && res.data?.allowed) {
        setStatusInfo((prev) => ({
          ...prev,
          freeDownloadsRemaining: res.data?.freeDownloadsRemaining ?? 0,
          hasActiveCoverLetterPlan:
            res.data?.hasActiveCoverLetterPlan ?? prev.hasActiveCoverLetterPlan,
        }));

        await captureLetterAsPdf();

        if (!res.data.hasActiveCoverLetterPlan) {
          toast.success(
            'Free download completed! Subscribe for ₦1,000/month for unlimited cover letter downloads.'
          );
        } else {
          toast.success('Cover letter PDF downloaded!');
        }
      } else if (res?.data?.requiresPayment || res?.data?.allowed === false) {
        setStatusInfo((prev) => ({ ...prev, freeDownloadsRemaining: 0 }));
        setPaywallType('cover_letter_monthly');
      } else {
        toast.error(res?.message || 'Unable to verify download access.');
      }
    } catch (err) {
      console.error('Cover letter PDF download error:', err);
      toast.error('Failed to download cover letter PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!content.trim()) {
      toast.error('Please generate or write your cover letter first.');
      return;
    }

    if (!statusInfo.hasPaidDocx) {
      setPaywallType('docx_unlock');
      return;
    }

    try {
      setDownloadingDocx(true);
      const blob = await api.coverLetters.exportDocx({
        documentId: activeId || undefined,
        category,
        senderName: senderName || 'Applicant',
        senderEmail,
        senderPhone,
        senderAddress,
        recipientName,
        recipientTitle,
        organization,
        targetRoleOrProgram,
        subjectLine,
        content,
      });

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeSlug = (senderName || 'Cover-Letter')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '');
      a.href = url;
      a.download = `${safeSlug}-${category === 'scholarship' ? 'Scholarship' : 'Job'
        }-Cover-Letter.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Editable .docx Word file downloaded!');
    } catch (err: unknown) {
      const maybeStatus = (err as { response?: { status?: number } })?.response
        ?.status;
      if (maybeStatus === 402) {
        setStatusInfo((prev) => ({ ...prev, hasPaidDocx: false }));
        setPaywallType('docx_unlock');
      } else {
        toast.error('Failed to generate .docx file.');
      }
    } finally {
      setDownloadingDocx(false);
    }
  };

  const formattedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const paragraphs = content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 font-sans antialiased selection:bg-accent-pink selection:text-white pb-24">
      <SleekToast />

      {/* Paywall Modal for ₦1,000/mo Cover Letter or ₦5,000 .docx */}
      {paywallType && (
        <CvPaywallModal
          paymentType={paywallType}
          onClose={() => setPaywallType(null)}
          onSuccess={() => {
            setPaywallType(null);
            loadStatusAndLetters();
          }}
        />
      )}

      <div className="w-full mx-auto px-4 sm:px-6 lg:px-14 py-8 space-y-8">
        {/* Top Navigation & Pricing Status */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800 pb-6">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => navigate('/applicant/dashboard')}
              className="text-xs font-mono uppercase tracking-widest text-zinc-400 hover:text-accent-cyan transition-colors cursor-pointer mb-2 inline-block"
            >
              ← Back to Dashboard
            </button>
            <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-white">
              AI Cover Letter{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent-cyan to-accent-pink">
                Studio
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              Generate tailored Job Application or Student Scholarship cover letters. First PDF download is free, every line stays 100% editable.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Cover Letter PDF Plan Status */}
            {statusInfo.hasActiveCoverLetterPlan ? (
              <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 text-xs font-mono">
                <FaCheckCircle />
                <span>
                  Cover Letter Plan Active (₦1,000/mo)
                </span>
              </span>
            ) : statusInfo.freeDownloadsRemaining > 0 ? (
              <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-accent-cyan/10 border border-accent-cyan/40 text-accent-cyan text-xs font-mono">
                <FaCheckCircle />
                <span>1 Free Download Left • Then ₦1,000/mo</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setPaywallType('cover_letter_monthly')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-accent-pink/15 border border-accent-pink/40 text-accent-pink hover:bg-accent-pink/25 text-xs font-mono cursor-pointer transition-colors"
              >
                <FaLock />
                <span>Free Download Used • Subscribe ₦1,000/mo</span>
              </button>
            )}

            {/* .DOCX Status */}
            {statusInfo.hasPaidDocx ? (
              <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 text-xs font-mono">
                <FaFileWord />
                <span>.DOCX Export Unlocked</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setPaywallType('docx_unlock')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-accent-cyan text-zinc-200 text-xs font-mono cursor-pointer transition-colors"
              >
                <FaFileWord className="text-accent-cyan" />
                <span>Unlock .DOCX (₦5,000)</span>
              </button>
            )}
          </div>
        </div>

        {/* Cover Letter Type Selector: Job vs Student Scholarship */}
        <div className="grid sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => handleCategorySwitch('job')}
            className={`p-5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-4 ${category === 'job'
                ? 'bg-accent-cyan/10 border-accent-cyan shadow-lg shadow-accent-cyan/10'
                : 'bg-[#0f0f12] border-zinc-800 hover:border-zinc-700'
              }`}
          >
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 text-lg ${category === 'job'
                  ? 'bg-accent-cyan text-black'
                  : 'bg-zinc-800 text-zinc-400'
                }`}
            >
              <FaBriefcase />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm uppercase tracking-wider text-white">
                  Job Seeker Cover Letter
                </h2>
                {category === 'job' && (
                  <span className="text-[10px] font-mono bg-accent-cyan text-black font-bold px-2 py-0.5 rounded">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Tailored to a job title, company, and job description — emphasizing career impact, ATS keywords, and role fit.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleCategorySwitch('scholarship')}
            className={`p-5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-4 ${category === 'scholarship'
                ? 'bg-accent-pink/10 border-accent-pink shadow-lg shadow-accent-pink/10'
                : 'bg-[#0f0f12] border-zinc-800 hover:border-zinc-700'
              }`}
          >
            <div
              className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 text-lg ${category === 'scholarship'
                  ? 'bg-accent-pink text-white'
                  : 'bg-zinc-800 text-zinc-400'
                }`}
            >
              <FaGraduationCap />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm uppercase tracking-wider text-white">
                  Student Scholarship Cover Letter
                </h2>
                {category === 'scholarship' && (
                  <span className="text-[10px] font-mono bg-accent-pink text-white font-bold px-2 py-0.5 rounded">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Crafted for scholarships, fellowships, grants, and university admissions — spotlighting academic merit, research vision, and impact.
              </p>
            </div>
          </button>
        </div>

        {/* Saved Cover Letters Strip */}
        {savedLetters.length > 0 && (
          <div className="bg-[#0f0f12] border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono uppercase tracking-widest text-zinc-400">
                Your Saved Cover Letters ({savedLetters.length})
              </span>
              <button
                type="button"
                onClick={handleNewDraft}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-accent-cyan hover:underline cursor-pointer"
              >
                <FaPlus className="text-[10px]" />
                <span>New Letter</span>
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {savedLetters.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleSelectSaved(item)}
                  className={`min-w-[220px] max-w-[260px] p-3 rounded-lg border cursor-pointer transition-all flex items-start justify-between gap-2 ${activeId === item.id
                      ? 'bg-zinc-900 border-accent-cyan'
                      : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                    }`}
                >
                  <div className="min-w-0">
                    <span
                      className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded ${item.category === 'scholarship'
                          ? 'bg-accent-pink/15 text-accent-pink'
                          : 'bg-accent-cyan/15 text-accent-cyan'
                        }`}
                    >
                      {item.category === 'scholarship' ? 'Scholarship' : 'Job'}
                    </span>
                    <p className="text-xs font-bold text-white truncate mt-1">
                      {item.title}
                    </p>
                    <p className="text-[10px] text-zinc-500 font-mono truncate">
                      {item.organization || 'Draft'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(item.id, e)}
                    title="Delete"
                    className="text-zinc-500 hover:text-red-400 p-1 cursor-pointer shrink-0"
                  >
                    <FaTrash className="text-xs" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Main 2-Column Builder */}
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* LEFT: Inputs & AI Generator */}
          <div className="lg:col-span-5 bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                1. Details & AI Prompt
              </h3>
              <button
                type="button"
                onClick={() => syncFromCvAndProfile(true)}
                disabled={syncingCv}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono text-accent-cyan hover:underline cursor-pointer disabled:opacity-50"
              >
                <FaSyncAlt className={syncingCv ? 'animate-spin' : ''} />
                <span>Sync from My CV</span>
              </button>
            </div>

            {/* Sender Info */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Your Full Name *
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Email
                </label>
                <input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Phone
                </label>
                <input
                  type="text"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                  className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Location / Address
                </label>
                <input
                  type="text"
                  value={senderAddress}
                  onChange={(e) => setSenderAddress(e.target.value)}
                  placeholder="Lagos, Nigeria"
                  className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                />
              </div>
            </div>

            {/* Target Info */}
            <div className="pt-2 border-t border-zinc-800 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    {category === 'scholarship'
                      ? 'Scholarship / Program Name *'
                      : 'Target Job Title *'}
                  </label>
                  <input
                    type="text"
                    value={targetRoleOrProgram}
                    onChange={(e) => setTargetRoleOrProgram(e.target.value)}
                    placeholder={
                      category === 'scholarship'
                        ? 'Chevening Scholarship / MSc AI'
                        : 'Senior Full Stack Engineer'
                    }
                    className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    {category === 'scholarship'
                      ? 'University / Funding Body *'
                      : 'Company Name *'}
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={
                      category === 'scholarship'
                        ? 'University of Oxford'
                        : 'Paystack / Stripe'
                    }
                    className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    Recipient Name
                  </label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder={
                      category === 'scholarship'
                        ? 'Scholarship Selection Committee'
                        : 'Hiring Manager'
                    }
                    className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    Tone
                  </label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                  >
                    <option value="Professional & Confident">Professional & Confident</option>
                    <option value="Academic & Persuasive">Academic & Persuasive</option>
                    <option value="Enthusiastic & Visionary">Enthusiastic & Visionary</option>
                    <option value="Concise & Executive">Concise & Executive</option>
                  </select>
                </div>
              </div>

              {category === 'scholarship' && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="text-[11px] font-mono uppercase text-zinc-400">
                      Academic Background (Degree, School, CGPA)
                    </label>
                    <input
                      type="text"
                      value={academicBackground}
                      onChange={(e) => setAcademicBackground(e.target.value)}
                      placeholder="B.Sc. Computer Science, UNILAG (4.65/5.00 CGPA)"
                      className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-pink rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-zinc-400">
                      Research Interests / Study Focus
                    </label>
                    <input
                      type="text"
                      value={researchInterests}
                      onChange={(e) => setResearchInterests(e.target.value)}
                      placeholder="Applied Machine Learning, Renewable Energy Grids..."
                      className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-pink rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  {category === 'scholarship'
                    ? 'Key Achievements / Leadership & Experience'
                    : 'Relevant Experience & Key Achievements'}
                </label>
                <textarea
                  rows={2}
                  value={keyAchievements}
                  onChange={(e) => setKeyAchievements(e.target.value)}
                  placeholder={
                    category === 'scholarship'
                      ? 'Dean’s list honors, undergraduate thesis on..., volunteered as...'
                      : '4+ years building React/Node apps, reduced API latency by 40%...'
                  }
                  className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                />
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  {category === 'scholarship'
                    ? 'Scholarship Prompt / Career Goals & Motivation'
                    : 'Paste Job Description / Role Requirements'}
                </label>
                <textarea
                  rows={4}
                  value={contextInput}
                  onChange={(e) => setContextInput(e.target.value)}
                  placeholder={
                    category === 'scholarship'
                      ? 'Explain why you chose this program, your post-study vision, and why you fit the scholarship criteria...'
                      : 'Paste the job description or key bullet points you want the cover letter tailored to...'
                  }
                  className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateAI}
              disabled={generating}
              className="w-full py-3.5 px-6 rounded-xl font-bold text-xs uppercase tracking-widest bg-gradient-to-r from-accent-cyan to-accent-pink text-black hover:opacity-95 transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
            >
              {generating ? (
                <>
                  <FaSpinner className="animate-spin" />
                  <span>Generating Cover Letter...</span>
                </>
              ) : (
                <>
                  <FaMagic />
                  <span>
                    {content.trim()
                      ? 'Regenerate Cover Letter'
                      : 'Generate Cover Letter'}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* RIGHT: Editable Cover Letter + Live Document Preview */}
          <div className="lg:col-span-7 space-y-5">
            {/* Toolbar */}
            <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center bg-zinc-950 p-1 rounded-lg border border-zinc-800 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${viewMode === 'split'
                      ? 'bg-accent-cyan text-black font-bold'
                      : 'text-zinc-400 hover:text-white'
                    }`}
                >
                  <FaEdit />
                  <span>Edit & Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md cursor-pointer transition-colors ${viewMode === 'preview'
                      ? 'bg-accent-cyan text-black font-bold'
                      : 'text-zinc-400 hover:text-white'
                    }`}
                >
                  <FaEye />
                  <span>Full Paper Preview</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-mono font-bold uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FaSave />
                  <span>{saving ? 'Saving...' : activeId ? 'Update Draft' : 'Save Draft'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-accent-cyan to-blue-600 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
                >
                  {downloadingPdf ? (
                    <FaSpinner className="animate-spin" />
                  ) : !statusInfo.hasActiveCoverLetterPlan &&
                    statusInfo.freeDownloadsRemaining <= 0 ? (
                    <FaLock />
                  ) : (
                    <FaDownload />
                  )}
                  <span>
                    {downloadingPdf
                      ? 'Generating PDF...'
                      : statusInfo.hasActiveCoverLetterPlan
                        ? 'Download PDF'
                        : statusInfo.freeDownloadsRemaining > 0
                          ? 'Download PDF (1 Free)'
                          : 'Download PDF (₦1,000/mo)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadDocx}
                  disabled={downloadingDocx}
                  className="px-4 py-2 rounded-lg bg-zinc-900 border border-accent-pink/60 hover:bg-accent-pink/15 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {downloadingDocx ? (
                    <FaSpinner className="animate-spin" />
                  ) : !statusInfo.hasPaidDocx ? (
                    <FaLock className="text-accent-pink" />
                  ) : (
                    <FaFileWord className="text-accent-cyan" />
                  )}
                  <span>
                    {downloadingDocx
                      ? 'Building .DOCX...'
                      : statusInfo.hasPaidDocx
                        ? 'Download .DOCX'
                        : 'Download .DOCX (₦5,000)'}
                  </span>
                </button>
              </div>
            </div>

            {/* Editable Fields */}
            {viewMode === 'split' && (
              <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                      2. Edit Your Cover Letter
                    </h3>
                    <p className="text-[11px] text-zinc-400 font-mono">
                      Every word, subject line, and paragraph below is 100% editable.
                    </p>
                  </div>

                  {previousContent !== null && (
                    <button
                      type="button"
                      onClick={handleRevertContent}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-mono rounded border border-zinc-700 cursor-pointer"
                    >
                      <FaUndo className="text-[10px]" />
                      <span>Revert Draft</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    Subject / Reference Line
                  </label>
                  <input
                    type="text"
                    value={subjectLine}
                    onChange={(e) => setSubjectLine(e.target.value)}
                    placeholder={
                      category === 'scholarship'
                        ? 'Application for Scholarship Program – Your Name'
                        : 'Application for Role Title – Your Name'
                    }
                    className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-mono uppercase text-zinc-400">
                    Letter Body (Separate paragraphs with a blank line)
                  </label>
                  <textarea
                    rows={12}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Click 'Generate Cover Letter' on the left, or write your cover letter directly here..."
                    className="w-full mt-1 bg-zinc-950 border border-zinc-800 px-4 py-3 text-sm text-white focus:outline-none focus:border-accent-cyan rounded-lg leading-relaxed font-sans"
                  />
                </div>

                {/* AI Polish / Refinement Bar */}
                <div className="pt-2 border-t border-zinc-800 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={refineInstruction}
                    onChange={(e) => setRefineInstruction(e.target.value)}
                    placeholder="Optional instruction (e.g. Make it more concise, emphasize leadership...)"
                    className="flex-1 bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-accent-cyan rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleImproveAI}
                    disabled={improving || !content.trim()}
                    className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-accent-cyan/40 text-accent-cyan text-xs font-mono font-bold uppercase rounded-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {improving ? (
                      <>
                        <FaSpinner className="animate-spin" />
                        <span>Refining...</span>
                      </>
                    ) : (
                      <>
                        <FaMagic />
                        <span>Polish</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Printable A4 Cover Letter Preview */}
            <div className="bg-zinc-900/40 p-2 sm:p-4 rounded-2xl border border-zinc-800 overflow-x-auto">
              <div
                ref={printRef}
                className="bg-white text-slate-900 w-full max-w-[794px] mx-auto p-10 sm:p-14 shadow-xl rounded-sm font-serif border border-slate-200 min-h-[760px]"
              >
                {/* Letterhead */}
                <header className="border-b-2 border-slate-900 pb-4 mb-6">
                  <h2 className="text-2xl font-extrabold uppercase tracking-wide text-slate-900 font-sans">
                    {senderName || 'YOUR FULL NAME'}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1.5 font-sans flex flex-wrap gap-x-3 gap-y-1">
                    {senderAddress && <span>{senderAddress}</span>}
                    {senderPhone && <span>• {senderPhone}</span>}
                    {senderEmail && <span>• {senderEmail}</span>}
                  </p>
                </header>

                {/* Date & Recipient */}
                <div className="text-xs sm:text-sm text-slate-700 space-y-4 mb-6 font-sans">
                  <p className="text-right">{formattedDate}</p>

                  {(recipientName || recipientTitle || organization) && (
                    <div className="leading-snug">
                      {recipientName && (
                        <p className="font-bold text-slate-900">{recipientName}</p>
                      )}
                      {recipientTitle && <p>{recipientTitle}</p>}
                      {organization && <p>{organization}</p>}
                    </div>
                  )}
                </div>

                {/* Subject */}
                {subjectLine && (
                  <p className="text-sm font-bold text-slate-900 mb-5 font-sans underline underline-offset-4">
                    {subjectLine}
                  </p>
                )}

                {/* Body */}
                <div className="space-y-4 text-[13.5px] leading-relaxed text-slate-800 text-justify">
                  {paragraphs.length > 0 ? (
                    paragraphs.map((para, i) => (
                      <p key={i} className="whitespace-pre-line">
                        {para}
                      </p>
                    ))
                  ) : (
                    <p className="text-slate-400 italic font-sans">
                      Your generated or written cover letter will appear here formatted for A4 PDF and Microsoft Word (.docx) export...
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
