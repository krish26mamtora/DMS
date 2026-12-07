import { Component, DestroyRef, inject, input, output, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { finalize } from "rxjs";
import {
  DocumentCategory,
  DocumentService,
} from "../../../../core/services/document.service";
import { getHomeErrorMessage } from "../../home-error-message";

@Component({
  selector: "app-category-manager",
  imports: [ReactiveFormsModule],
  templateUrl: "./category-manager.component.html",
  styleUrl: "./category-manager.component.scss",
})
export class CategoryManagerComponent {
  readonly categories = input.required<DocumentCategory[]>();
  readonly close = output<void>();
  readonly saved = output<{ category: DocumentCategory; created: boolean }>();

  private readonly documentsApi = inject(DocumentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(FormBuilder);
  protected readonly selectedCategory = signal<DocumentCategory | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly form = this.formBuilder.nonNullable.group({
    name: ["", [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
  });

  protected editCategory(category: DocumentCategory): void {
    this.selectedCategory.set(category);
    this.form.setValue({ name: category.name });
    this.form.markAsUntouched();
    this.errorMessage.set(null);
  }

  protected startCreate(): void {
    this.selectedCategory.set(null);
    this.form.reset({ name: "" });
    this.errorMessage.set(null);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const category = this.selectedCategory();
    const name = this.form.controls.name.value.trim();
    if (name.length < 2) {
      this.form.controls.name.setErrors({ minlength: true });
      this.form.controls.name.markAsTouched();
      return;
    }

    const request = category
      ? this.documentsApi.updateCategory(category.id, name)
      : this.documentsApi.createCategory(name);

    this.errorMessage.set(null);
    this.isSaving.set(true);
    request
      .pipe(
        finalize(() => this.isSaving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (savedCategory) => {
          this.saved.emit({
            category: savedCategory,
            created: category === null,
          });
        },
        error: (error: unknown) => {
          this.errorMessage.set(
            getHomeErrorMessage(error, "The category could not be saved."),
          );
        },
      });
  }

  protected closeDialog(): void {
    if (!this.isSaving()) {
      this.close.emit();
    }
  }
}
