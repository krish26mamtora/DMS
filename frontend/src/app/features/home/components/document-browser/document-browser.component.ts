import { DatePipe } from "@angular/common";
import {
  Component,
  DestroyRef,
  OnInit,
  input,
  output,
} from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { debounceTime, distinctUntilChanged } from "rxjs";
import {
  DocumentFilters,
  DocumentListItem,
  DocumentPage,
  DocumentScope,
} from "../../../../core/services/document.service";

@Component({
  selector: "app-document-browser",
  imports: [DatePipe, ReactiveFormsModule],
  templateUrl: "./document-browser.component.html",
  styleUrl: "./document-browser.component.scss",
})
export class DocumentBrowserComponent implements OnInit {
  readonly isAdmin = input(false);
  readonly scope = input.required<DocumentScope>();
  readonly documents = input.required<DocumentListItem[]>();
  readonly categories = input.required<Array<{ id: number; name: string }>>();
  readonly pagination = input.required<DocumentPage["pagination"]>();
  readonly isLoadingDocuments = input(false);
  readonly loadError = input<string | null>(null);

  readonly scopeChange = output<DocumentScope>();
  readonly filtersChange = output<
    Pick<DocumentFilters, "search" | "categoryId" | "sort">
  >();
  readonly pageChange = output<number>();
  readonly retry = output<void>();
  readonly share = output<DocumentListItem>();
  readonly download = output<DocumentListItem>();
  readonly delete = output<DocumentListItem>();

  protected readonly searchControl = new FormControl("", { nonNullable: true });
  protected categoryFilter: number | null = null;
  protected sortOrder: "newest" | "oldest" = "newest";

  constructor(private readonly destroyRef: DestroyRef) {}

  ngOnInit(): void {
    this.searchControl.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.emitFilters());
  }

  protected setScope(scope: DocumentScope): void {
    if (scope === "all" && !this.isAdmin()) {
      return;
    }
    this.scopeChange.emit(scope);
  }

  protected onCategoryChanged(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.categoryFilter = value ? Number(value) : null;
    this.emitFilters();
  }

  protected onSortChanged(event: Event): void {
    this.sortOrder = (event.target as HTMLSelectElement).value as
      | "newest"
      | "oldest";
    this.emitFilters();
  }

  protected changePage(page: number): void {
    if (page >= 1 && page <= this.pagination().totalPages) {
      this.pageChange.emit(page);
    }
  }

  protected fileType(document: DocumentListItem): string {
    return document.originalFileName.split(".").pop()?.toUpperCase() ?? "FILE";
  }

  protected formatFileSize(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(0)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private emitFilters(): void {
    this.filtersChange.emit({
      search: this.searchControl.value,
      categoryId: this.categoryFilter,
      sort: this.sortOrder,
    });
  }
}
