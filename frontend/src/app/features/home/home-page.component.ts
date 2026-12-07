import { Component, DestroyRef, OnInit, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Router, RouterLink } from "@angular/router";
import { finalize, forkJoin } from "rxjs";
import { AuthService } from "../../core/services/auth.service";
import {
  DocumentFilters,
  DocumentCategory,
  DocumentListItem,
  DocumentPage,
  DocumentScope,
  DocumentService,
  UploadPolicy,
} from "../../core/services/document.service";
import { getHomeErrorMessage } from "./home-error-message";
import { DocumentBrowserComponent } from "./components/document-browser/document-browser.component";
import { ShareDialogComponent } from "./components/share-dialog/share-dialog.component";
import { UploadDialogComponent } from "./components/upload-dialog/upload-dialog.component";
import { CategoryManagerComponent } from "./components/category-manager/category-manager.component";

@Component({
  selector: "app-home-page",
  imports: [
    RouterLink,
    DocumentBrowserComponent,
    UploadDialogComponent,
    ShareDialogComponent,
    CategoryManagerComponent,
  ],
  templateUrl: "./home-page.component.html",
  styleUrl: "./home-page.component.scss",
})
export class HomePageComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly documentsApi = inject(DocumentService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly isAdmin = computed(
    () => this.auth.currentUser()?.role === "ADMIN",
  );
  protected readonly scope = signal<DocumentScope>("owned");
  protected readonly documents = signal<DocumentListItem[]>([]);
  protected readonly categories = signal<Array<{ id: number; name: string }>>([]);
  protected readonly uploadPolicy = signal<UploadPolicy | null>(null);
  protected readonly pagination = signal<DocumentPage["pagination"]>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 0,
  });
  protected readonly isLoading = signal(true);
  protected readonly isLoadingDocuments = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionMessage = signal<string | null>(null);
  protected readonly isUploadOpen = signal(false);
  protected readonly isCategoryManagerOpen = signal(false);
  protected readonly selectedDocument = signal<DocumentListItem | null>(null);

  private filters: Pick<
    DocumentFilters,
    "search" | "categoryId" | "sort"
  > = {
    search: "",
    categoryId: null,
    sort: "newest",
  };
  private documentRequestId = 0;

  ngOnInit(): void {
    this.auth
      .getCurrentUser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (user) => {
          this.scope.set(user.role === "ADMIN" ? "all" : "owned");
          this.loadReferenceData();
        },
        error: () => {
          this.auth.logout();
          void this.router.navigateByUrl("/login");
        },
      });
  }

  protected setScope(scope: DocumentScope): void {
    if (scope === "all" && !this.isAdmin()) {
      return;
    }

    this.scope.set(scope);
    this.resetPage();
    this.loadDocuments();
  }

  protected setFilters(
    filters: Pick<DocumentFilters, "search" | "categoryId" | "sort">,
  ): void {
    this.filters = filters;
    this.resetPage();
    this.loadDocuments();
  }

  protected changePage(page: number): void {
    if (page < 1 || page > this.pagination().totalPages) {
      return;
    }

    this.pagination.update((current) => ({ ...current, page }));
    this.loadDocuments();
  }

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl("/login");
  }

  protected openUpload(): void {
    this.isUploadOpen.set(true);
  }

  protected handleUploadComplete(): void {
    this.isUploadOpen.set(false);
    this.actionMessage.set("Document uploaded successfully.");
    this.pagination.update((current) => ({ ...current, page: 1 }));
    this.loadDocuments();
  }

  protected openShareInfo(document: DocumentListItem): void {
    this.selectedDocument.set(document);
  }

  protected downloadDocument(document: DocumentListItem): void {
    if (!document.canDownload) {
      return;
    }

    this.actionMessage.set(null);
    this.documentsApi
      .downloadDocument(document.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (file) => {
          const url = URL.createObjectURL(file);
          const link = window.document.createElement("a");
          link.href = url;
          link.download = document.originalFileName;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: (error: unknown) => {
          this.actionMessage.set(
            getHomeErrorMessage(error, "The document could not be downloaded."),
          );
        },
      });
  }

  protected deleteDocument(document: DocumentListItem): void {
    if (
      !document.canDelete ||
      !window.confirm(`Delete "${document.name}" permanently?`)
    ) {
      return;
    }

    this.actionMessage.set(null);
    this.documentsApi
      .deleteDocument(document.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.actionMessage.set("Document deleted.");
          if (
            this.documents().length === 1 &&
            this.pagination().page > 1
          ) {
            this.pagination.update((current) => ({
              ...current,
              page: current.page - 1,
            }));
          }
          this.loadDocuments();
        },
        error: (error: unknown) => {
          this.actionMessage.set(
            getHomeErrorMessage(error, "The document could not be deleted."),
          );
        },
      });
  }

  protected onShareChanged(): void {
    this.loadDocuments();
  }

  protected onCategorySaved(event: {
    category: DocumentCategory;
    created: boolean;
  }): void {
    this.categories.update((categories) =>
      [...categories.filter(({ id }) => id !== event.category.id), event.category]
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
    this.isCategoryManagerOpen.set(false);
    this.actionMessage.set(
      event.created ? "Category created." : "Category name updated.",
    );
    this.loadDocuments();
  }

  private resetPage(): void {
    this.pagination.update((current) => ({ ...current, page: 1 }));
  }

  private loadReferenceData(): void {
    forkJoin({
      categories: this.documentsApi.getCategories(),
      policy: this.documentsApi.getUploadPolicy(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ categories, policy }) => {
          this.categories.set(categories);
          this.uploadPolicy.set(policy);
          this.loadDocuments();
        },
        error: (error: unknown) => {
          this.isLoading.set(false);
          this.loadError.set(
            getHomeErrorMessage(error, "Workspace details could not be loaded."),
          );
        },
      });
  }

  protected loadDocuments(): void {
    const requestId = ++this.documentRequestId;
    this.isLoadingDocuments.set(true);
    this.loadError.set(null);

    const filters: DocumentFilters = {
      ...this.filters,
      scope: this.scope(),
      page: this.pagination().page,
      pageSize: this.pagination().pageSize,
    };

    this.documentsApi
      .getDocuments(filters)
      .pipe(
        finalize(() => {
          if (requestId === this.documentRequestId) {
            this.isLoadingDocuments.set(false);
            this.isLoading.set(false);
          }
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          if (requestId === this.documentRequestId) {
            this.documents.set(result.data);
            this.pagination.set(result.pagination);
          }
        },
        error: (error: unknown) => {
          if (requestId === this.documentRequestId) {
            this.loadError.set(
              getHomeErrorMessage(error, "Documents could not be loaded."),
            );
          }
        },
      });
  }
}
