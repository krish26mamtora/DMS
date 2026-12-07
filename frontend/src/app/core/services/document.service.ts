import { HttpClient, HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { map, Observable } from "rxjs";
import { API_BASE_URL } from "../config/api.config";

export type DocumentScope = "owned" | "shared" | "all";
export type SharePermission = "VIEW" | "DOWNLOAD";

export interface DocumentCategory {
  id: number;
  name: string;
}

export interface UploadType {
  extension: string;
  mimeType: string;
}

export interface UploadPolicy {
  maxFileSizeBytes: number;
  maxFileSizeLabel: string;
  allowedTypes: UploadType[];
}

export interface DocumentListItem {
  id: number;
  name: string;
  description: string | null;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  categoryId: number;
  category: DocumentCategory;
  uploadedById: number;
  uploadedBy: {
    id: number;
    email: string;
    name: string | null;
  };
  createdAt: string;
  updatedAt: string;
  permission: SharePermission | null;
  canManage: boolean;
  canDelete: boolean;
  canDownload: boolean;
}

export interface DocumentShare {
  id: number;
  permission: SharePermission;
  createdAt: string;
  sharedWith: {
    id: number;
    email: string;
    name: string | null;
  };
}

export interface DocumentFilters {
  scope: DocumentScope;
  search: string;
  categoryId: number | null;
  sort: "newest" | "oldest";
  page: number;
  pageSize: number;
}

export interface DocumentPage {
  data: DocumentListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

interface CategoryResponse extends ApiResponse<DocumentCategory[]> {
  count: number;
}

interface DocumentPageResponse extends DocumentPage {
  success: boolean;
}

@Injectable({ providedIn: "root" })
export class DocumentService {
  private readonly http = inject(HttpClient);

  getUploadPolicy(): Observable<UploadPolicy> {
    return this.http
      .get<ApiResponse<UploadPolicy>>(`${API_BASE_URL}/documents/upload-policy`)
      .pipe(map((response) => response.data));
  }

  getCategories(): Observable<DocumentCategory[]> {
    return this.http
      .get<CategoryResponse>(`${API_BASE_URL}/categories`)
      .pipe(map((response) => response.data));
  }

  createCategory(name: string): Observable<DocumentCategory> {
    return this.http
      .post<ApiResponse<DocumentCategory>>(`${API_BASE_URL}/categories`, {
        name,
      })
      .pipe(map((response) => response.data));
  }

  updateCategory(id: number, name: string): Observable<DocumentCategory> {
    return this.http
      .put<ApiResponse<DocumentCategory>>(`${API_BASE_URL}/categories/${id}`, {
        name,
      })
      .pipe(map((response) => response.data));
  }

  getDocuments(filters: DocumentFilters): Observable<DocumentPage> {
    let params = new HttpParams()
      .set("scope", filters.scope)
      .set("sort", filters.sort)
      .set("page", filters.page)
      .set("pageSize", filters.pageSize);

    if (filters.search.trim()) {
      params = params.set("search", filters.search.trim());
    }
    if (filters.categoryId !== null) {
      params = params.set("categoryId", filters.categoryId);
    }

    return this.http
      .get<DocumentPageResponse>(`${API_BASE_URL}/documents`, { params })
      .pipe(map(({ data, pagination }) => ({ data, pagination })));
  }

  uploadDocument(formData: FormData): Observable<DocumentListItem> {
    return this.http
      .post<ApiResponse<DocumentListItem>>(
        `${API_BASE_URL}/documents`,
        formData,
      )
      .pipe(map((response) => response.data));
  }

  getDocumentShares(documentId: number): Observable<DocumentShare[]> {
    return this.http
      .get<ApiResponse<DocumentShare[]>>(
        `${API_BASE_URL}/documents/${documentId}/shares`,
      )
      .pipe(map((response) => response.data));
  }

  shareDocument(
    documentId: number,
    email: string,
    permission: SharePermission,
  ): Observable<DocumentShare> {
    return this.http
      .post<ApiResponse<DocumentShare>>(
        `${API_BASE_URL}/documents/${documentId}/share`,
        { email, permission },
      )
      .pipe(map((response) => response.data));
  }

  revokeShare(documentId: number, userId: number): Observable<void> {
    return this.http.delete<void>(
      `${API_BASE_URL}/documents/${documentId}/share/${userId}`,
    );
  }

  downloadDocument(documentId: number): Observable<Blob> {
    return this.http.get(`${API_BASE_URL}/documents/${documentId}/download`, {
      responseType: "blob",
    });
  }

  deleteDocument(documentId: number): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/documents/${documentId}`);
  }
}
