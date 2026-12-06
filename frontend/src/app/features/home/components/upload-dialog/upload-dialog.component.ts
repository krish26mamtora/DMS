import {
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { finalize } from "rxjs";
import {
  DocumentService,
  UploadPolicy,
} from "../../../../core/services/document.service";
import { getHomeErrorMessage } from "../../home-error-message";

@Component({
  selector: "app-upload-dialog",
  imports: [ReactiveFormsModule],
  templateUrl: "./upload-dialog.component.html",
  styleUrl: "./upload-dialog.component.scss",
})
export class UploadDialogComponent {
  readonly categories = input.required<Array<{ id: number; name: string }>>();
  readonly policy = input.required<UploadPolicy>();
  readonly close = output<void>();
  readonly uploaded = output<void>();

  private readonly documentsApi = inject(DocumentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(FormBuilder);
  protected readonly form = this.formBuilder.nonNullable.group({
    categoryId: ["", [Validators.required]],
    name: ["", [Validators.maxLength(255)]],
    description: ["", [Validators.maxLength(5000)]],
  });
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly selectedFileError = signal<string | null>(null);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly isUploading = signal(false);

  protected onFileSelected(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const file = inputElement.files?.[0] ?? null;
    this.selectedFile.set(null);
    this.selectedFileError.set(null);

    if (!file) {
      return;
    }

    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    const supportedType = this.policy().allowedTypes.find(
      (type) => type.extension === extension,
    );

    if (!supportedType || file.type !== supportedType.mimeType) {
      this.selectedFileError.set("Choose a supported document file type.");
      inputElement.value = "";
      return;
    }

    if (file.size > this.policy().maxFileSizeBytes) {
      this.selectedFileError.set(
        `This file is larger than ${this.policy().maxFileSizeLabel}.`,
      );
      inputElement.value = "";
      return;
    }

    this.selectedFile.set(file);
    this.uploadError.set(null);
  }

  protected submit(): void {
    this.uploadError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const file = this.selectedFile();
    if (!file) {
      this.selectedFileError.set("Choose a document to upload.");
      return;
    }

    const values = this.form.getRawValue();
    const formData = new FormData();
    formData.append("file", file);
    formData.append("categoryId", values.categoryId);
    if (values.name.trim()) {
      formData.append("name", values.name.trim());
    }
    if (values.description.trim()) {
      formData.append("description", values.description.trim());
    }

    this.isUploading.set(true);
    this.documentsApi
      .uploadDocument(formData)
      .pipe(
        finalize(() => this.isUploading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.uploaded.emit(),
        error: (error: unknown) => {
          this.uploadError.set(
            getHomeErrorMessage(error, "The document could not be uploaded."),
          );
        },
      });
  }

  protected closeDialog(): void {
    if (!this.isUploading()) {
      this.close.emit();
    }
  }

  protected acceptedExtensions(): string {
    return this.policy()
      .allowedTypes.map((type) => type.extension)
      .join(",");
  }

  protected allowedTypeLabels(): string {
    return this.policy()
      .allowedTypes.map((type) => type.extension.slice(1).toUpperCase())
      .join(", ");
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
}
