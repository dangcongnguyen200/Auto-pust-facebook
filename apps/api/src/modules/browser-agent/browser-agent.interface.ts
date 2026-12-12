export interface BrowserAgentResult {
  url: string;
  status: 'success' | 'error' | 'unknown';
  requiresLogin: boolean;
  loginInstructions?: string;
  formFields: FormField[];
  extractedData: ExtractedData;
  needsManualReview: boolean;
}

export interface FormField {
  type: 'text' | 'textarea' | 'number' | 'price' | 'select' | 'radio' | 'checkbox' | 'date' | 'location' | 'image-upload' | 'file-upload' | 'rich-text';
  name: string;
  label: string;
  required: boolean;
  placeholder?: string;
  placeholderText?: string;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: any;
}

export interface ExtractedData {
  title: string | null;
  description: string | null;
  price: number | null;
  area: number | null;
  address: string | null;
  phone: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  furniture: string | null;
  utilities: string | null;
  images: string[];
  listingType?: 'rent' | 'sale' | 'unknown';
}

export interface BrowserSession {
  sessionId: string;
  url: string;
  createdAt: Date;
  lastAccessed: Date;
  isActive: boolean;
  hasLogin: boolean;
  loginMethod?: 'manual' | 'session-cookie' | 'oauth';
}