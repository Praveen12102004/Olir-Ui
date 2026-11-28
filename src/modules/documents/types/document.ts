export interface DocumentPageBox {
  page_number: number;
  width_pt: number;
  height_pt: number;
  rotation: number;
}

export interface DocumentMetadata {
  pdf_version: string | null;
  author: string | null;
  creator: string | null;
  producer: string | null;
  subject: string | null;
  keywords: string | null;
  page_boxes: DocumentPageBox[];
  security_flags: Record<string, unknown>;
}

export interface DocumentSummary {
  id: string;
  organisation_id: string;
  uploaded_by_user_id: string;
  original_filename: string;
  title: string;
  mime_type: string;
  byte_size: number;
  sha256_checksum: string;
  page_count: number;
  status: string;
  is_encrypted: boolean;
  has_javascript: boolean;
  has_embedded_files: boolean;
  warnings: string[];
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  latest_version_id: string;
  version_number: number;
  metadata: DocumentMetadata;
}
