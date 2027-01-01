import axios from 'axios';
import type { AxiosInstance, AxiosError } from 'axios';

const API_BASE_URL = '/api';

export interface RegisterData {
  firstName: string;
  lastName: string;
  phone: string;
  address: string;
  state: string;
  country: string;
  years_of_experience: number;
  email: string;
  password: string;
  userType: 'applicant' | 'recruiter';
}

export interface Cv {
  cv: File;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface JobData {
  title: string;
  description: string;
  location: string;
  salary?: number;
  requirements: string[];
  type?: 'full-time' | 'part-time' | 'contract' | 'remote';
}

export interface ApplicantProfileData {
  firstName?: string;
  lastName?: string;
  phone?: string;
  address?: string;
  state?: string;
  country?: string;
  years_of_experience?: number;
  skills?: string[];
  bio?: string;
}

export interface RecruiterProfileData {
  firstName?: string;
  lastName?: string;
  phone?: string;
  company?: string;
  position?: string;
  bio?: string;
}

export interface InterviewData {
  date: string;
  time: string;
  location?: string;
  notes?: string;
}

export interface OfferData {
  salary: number;
  startDate: string;
  notes?: string;
}

export interface LinksInfo {
  linkedIn?: string;
  portfolio?: string;
  github?: string;
  twitter?: string;
  facebook?: string;
}

export interface CvCreatePayload {
  personalInfo?: {
    phone?: string;
    position?: string;
    firstName?: string;
    lastName?: string;
    address?: string;
  };
  links?: LinksInfo;
  skills?: string[];
  experiences?: Array<{
    company?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
    isCurrent?: boolean;
    description?: string;
  }>;
  educations?: Array<{
    institution?: string;
    degree?: string;
    department?: string;
    startDate?: string;
    endDate?: string;
  }>;
  projects?: Array<{
    name?: string;
    description?: string;
    technologies?: string[];
    link?: string;
  }>;
  references?: Array<{
    name?: string;
    position?: string;
    company?: string;
    email?: string;
    phone?: string;
  }>;
  professionalSummary?: string;
}

export interface CvGenerateSummaryPayload {
  personalInfo?: {
    position?: string;
    phone?: string;
  };
  skills?: string[];
  experiences?: Array<{
    company?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
    isCurrent?: boolean;
    description?: string;
  }>;
  educations?: Array<{
    institution?: string;
    degree?: string;
    department?: string;
    startDate?: string;
    endDate?: string;
  }>;
}

interface ContactRequest {
  name: string;
  email: string;
  subject: string;
  message: string;
}

interface ContactResponse {
  success: boolean;
  message: string;
}

interface ForgotPasswordRequest {
  email: string;
}

interface ForgotPasswordResponse {
  success: boolean;
  message: string;
}

interface ResetPasswordRequest {
  token: string;
  password: string;
}

interface ResetPasswordResponse {
  success: boolean;
  message: string;
}


class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.client.interceptors.request.use((config) => {
      const data = sessionStorage.getItem('auth');
      if (data) {
        const { token } = JSON.parse(data);
        if (token) config.headers.Authorization = `Bearer ${token}`;
      } else {
        const fallbackToken = localStorage.getItem('token');
        if (fallbackToken) {
          config.headers.Authorization = `Bearer ${fallbackToken}`;
        }
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response.data,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          sessionStorage.removeItem('auth');
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          const isAdminRoute = window.location.pathname.startsWith('/admin');
          window.location.href = isAdminRoute ? '/admin/login' : '/login';
        }
        return Promise.reject(error);
      },
    );
  }

  // Auth endpoints
  auth = {
    register: (data: RegisterData) =>
      this.client.post('/auth/register', data),

    login: (data: LoginData) =>
      this.client.post('/auth/login', data),

    logout: () =>
      this.client.post('/auth/user/logout'),

    refreshToken: () =>
      this.client.post('/auth/refresh-token'),

    getCurrentUser: () =>
      this.client.get('/auth/get-single-user'),

    contact: async (data: ContactRequest): Promise<ContactResponse> => {
      return this.client.post('/auth/contact', data);
    },

    forgotPassword: async ( data: ForgotPasswordRequest ): Promise<ForgotPasswordResponse> => { return this.client.post('/auth/forgot-password', data); }, resetPassword: async ( data: ResetPasswordRequest ): Promise<ResetPasswordResponse> => { return this.client.post('/auth/reset-password', data); },
  };

  // Job endpoints
  jobs = {
    list: () =>
      this.client.get('/jobs/all-jobs'),

    get: (id: string) =>
      this.client.get(`/jobs/get-single-job/${id}`),

    create: (data: JobData) =>
      this.client.post('/jobs/create-job', data),

    improveDescription: (data: {
      title?: string;
      company?: string;
      description: string;
      requirements?: string[];
      experienceLevel?: string;
      type?: string;
      location?: string;
    }) =>
      this.client.post('/jobs/improve-description', data),

    update: (id: string, data: Partial<JobData>) =>
      this.client.put(`/jobs/update-job/${id}`, data),

    delete: (id: string) =>
      this.client.delete(`/jobs/delete-job/${id}`),

    getRecruiterJobs: () =>
      this.client.get('/jobs/recruiter-jobs'),
  };

  // Applicant endpoints
  applicants = {
    getProfile: () =>
      this.client.get('/applicant/profile'),

    updateApplication: (data: ApplicantProfileData) =>
      this.client.put('/applicant/profile', data),

    getApplications: () =>
      this.client.get('/applicant/applications'),

    uploadCV: (file: File) => {
      const formData = new FormData();
      formData.append('cv', file);
      return this.client.put('/applicant/upload-cv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },

    parseCV: (data: Cv) => {
      const formData = new FormData();
      formData.append('cv', data.cv);
      return this.client.post('/applicant/parse-cv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },

    completeProfile: (data: ApplicantProfileData) =>
      this.client.put('/applicant/complete-profile', data),

    submitApplication: (jobId: string) =>
      this.client.post(`/applicant/apply/${jobId}`),
  };

  // Recruiter endpoints
  recruiters = {
    getDashboard: () =>
      this.client.get('/recruiters/dashboard'),

    getProfile: () =>
      this.client.get('/recruiters/profile'),

    updateProfile: (data: RecruiterProfileData) =>
      this.client.put('/recruiters/profile', data),

    getCandidates: () =>
      this.client.get('/recruiters/candidates'),

    getCandidate: (id: string) =>
      this.client.get(`/recruiters/candidates/${id}`),

    scheduleInterview: (candidateId: string, data: InterviewData) =>
      this.client.post(`/recruiters/candidates/${candidateId}/interview`, data),

    sendOffer: (candidateId: string, data: OfferData) =>
      this.client.post(`/recruiters/candidates/${candidateId}/offer`, data),
  };

  // CV Builder endpoints
  cv = {
    getMe: () =>
      this.client.get('/cv/me'),

    create: (data: CvCreatePayload) =>
      this.client.post('/cv/create', data),

    generateSummary: (data: CvGenerateSummaryPayload) =>
      this.client.post('/cv/generate-summary', data),

    parseCV: (file: File) => {
      const formData = new FormData();
      formData.append('cv', file);
      return this.client.post('/cv/parse-cv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },

    improveExperience: (data: {
      role?: string;
      company?: string;
      description: string;
    }) => this.client.post('/cv/improve-experience', data),

    exportDocx: (data: Record<string, unknown>) =>
      this.client.post('/cv/export-docx', data, {
        responseType: 'blob',
      }) as Promise<Blob>,
  };

  // Cover Letter endpoints
  coverLetters = {
    list: () => this.client.get('/cover-letters'),

    get: (id: string) => this.client.get(`/cover-letters/${id}`),

    create: (data: {
      category: 'job' | 'scholarship';
      title?: string;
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
    }) => this.client.post('/cover-letters', data),

    update: (id: string, data: Record<string, unknown>) =>
      this.client.put(`/cover-letters/${id}`, data),

    delete: (id: string) => this.client.delete(`/cover-letters/${id}`),

    generate: (data: {
      category: 'job' | 'scholarship';
      applicantName: string;
      recipientName?: string;
      recipientTitle?: string;
      organization: string;
      targetRoleOrProgram: string;
      contextInput?: string;
      tone?: string;
      skills?: string[];
      experienceSummary?: string;
      educationSummary?: string;
      academicBackground?: string;
      researchInterests?: string;
      keyAchievements?: string;
    }) => this.client.post('/cover-letters/generate', data),

    improve: (data: {
      category: 'job' | 'scholarship';
      currentContent: string;
      instruction?: string;
      targetRoleOrProgram?: string;
      organization?: string;
    }) => this.client.post('/cover-letters/improve', data),

    exportDocx: (data: {
      documentId?: string;
      category: 'job' | 'scholarship';
      senderName: string;
      senderEmail?: string;
      senderPhone?: string;
      senderAddress?: string;
      recipientName?: string;
      recipientTitle?: string;
      organization?: string;
      targetRoleOrProgram?: string;
      subjectLine?: string;
      content: string;
    }) =>
      this.client.post('/cover-letters/export-docx', data, {
        responseType: 'blob',
      }) as Promise<Blob>,
  };

  // Payment endpoints
  payments = {
    initializeSubscription: (plan: 'monthly' | 'yearly') =>
      this.client.post('/payments/cv/initialize', { plan }),

    verifyPayment: (data: {
      checkoutId: string;
      chargeId?: string;
      productType?: 'cv_builder' | 'cover_letter_monthly' | 'docx_unlock';
    }) => this.client.post('/payments/cv/verify', data),

    activateSubscription: (plan: 'monthly' | 'yearly' = 'monthly') =>
      this.client.post('/payments/recruiter/activate', { plan }),

    getSubscriptionStatus: () =>
      this.client.get('/payments/status'),

    initializeCvPayment: () =>
      this.client.post('/payments/cv/initialize'),

    verifyCvPayment: () =>
      this.client.post('/payments/cv/verify'),

    getCvStatus: () =>
      this.client.get('/payments/cv/status'),

    consumeCvDownload: (templateType: 'professional' | 'academic' = 'professional') =>
      this.client.post('/payments/cv/consume-download', { templateType }),

    initializeCoverLetterPayment: () =>
      this.client.post('/payments/cover-letter/initialize'),

    verifyCoverLetterPayment: (data?: { checkoutId?: string; chargeId?: string }) =>
      this.client.post('/payments/cover-letter/verify', data || {}),

    getCoverLetterStatus: () =>
      this.client.get('/payments/cover-letter/status'),

    consumeCoverLetterDownload: (data?: {
      category?: 'job' | 'scholarship';
      documentId?: string;
    }) => this.client.post('/payments/cover-letter/consume-download', data || {}),

    initializeDocxPayment: () =>
      this.client.post('/payments/docx/initialize'),

    verifyDocxPayment: (data?: { checkoutId?: string; chargeId?: string }) =>
      this.client.post('/payments/docx/verify', data || {}),

    getDocxStatus: () =>
      this.client.get('/payments/docx/status'),
  };

  // Admin endpoints
  admin = {
    getStats: () => this.client.get('/admin/stats'),

    getDownloadAnalytics: (days = 14) =>
      this.client.get(`/admin/analytics/downloads?days=${days}`),

    getUsers: (params?: { page?: number; limit?: number; search?: string; role?: string }) => {
      const qs = new URLSearchParams();
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.search) qs.set('search', params.search);
      if (params?.role) qs.set('role', params.role);
      return this.client.get(`/admin/users?${qs.toString()}`);
    },

    updateUser: (
      id: string,
      data: { firstName?: string; lastName?: string; role?: 'applicant' | 'recruiter' | 'admin' }
    ) => this.client.put(`/admin/users/${id}`, data),

    deleteUser: (id: string) => this.client.delete(`/admin/users/${id}`),

    sendIndividualEmail: (data: {
      recipientId?: string;
      email?: string;
      subject: string;
      message: string;
      heading?: string;
      buttonText?: string;
      buttonUrl?: string;
      banner?: string;
    }) => this.client.post('/admin/emails/send', data),

    sendBulkAnnouncement: (data: {
      subject: string;
      message: string;
      heading?: string;
      buttonText?: string;
      buttonUrl?: string;
      banner?: string;
    }) => this.client.post('/admin/emails/bulk-send', data),

    sendHolidayAnnouncement: (data: {
      subject: string;
      message: string;
      heading?: string;
      buttonText?: string;
      buttonUrl?: string;
      banner?: string;
    }) => this.client.post('/admin/emails/holiday-announcement', data),

    uploadEmailBanner: (file: File) => {
      const formData = new FormData();
      formData.append('banner', file);
      return this.client.post('/admin/emails/banner', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },

    getAnnouncements: () => this.client.get('/admin/announcements'),

    deleteAnnouncement: (id: string) =>
      this.client.delete(`/admin/announcements/${id}`),
  };
}

export default new ApiClient();