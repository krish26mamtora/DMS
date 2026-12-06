import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { finalize } from "rxjs";
import {
  DocumentListItem,
  DocumentService,
  DocumentShare,
  SharePermission,
} from "../../../../core/services/document.service";
import { getHomeErrorMessage } from "../../home-error-message";

@Component({
  selector: "app-share-dialog",
  imports: [ReactiveFormsModule],
  templateUrl: "./share-dialog.component.html",
  styleUrl: "./share-dialog.component.scss",
})
export class ShareDialogComponent {
  readonly document = input.required<DocumentListItem>();
  readonly close = output<void>();
  readonly changed = output<void>();

  private readonly documentsApi = inject(DocumentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(FormBuilder);
  private shareRequestId = 0;
  protected readonly shares = signal<DocumentShare[]>([]);
  protected readonly isLoadingShares = signal(false);
  protected readonly shareError = signal<string | null>(null);
  protected readonly shareMessage = signal<string | null>(null);
  protected readonly isSharing = signal(false);
  protected readonly form = this.formBuilder.nonNullable.group({
    email: ["", [Validators.required, Validators.email, Validators.maxLength(191)]],
    permission: ["VIEW" as SharePermission, [Validators.required]],
  });

  constructor() {
    effect(() => {
      const documentId = this.document().id;
      this.shares.set([]);
      this.shareError.set(null);
      this.shareMessage.set(null);
      this.form.reset({ email: "", permission: "VIEW" });
      this.loadShares(documentId);
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, permission } = this.form.getRawValue();
    this.shareError.set(null);
    this.shareMessage.set(null);
    this.isSharing.set(true);
    this.documentsApi
      .shareDocument(this.document().id, email.trim(), permission)
      .pipe(
        finalize(() => this.isSharing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.shareMessage.set("Document access updated.");
          this.form.reset({ email: "", permission: "VIEW" });
          this.loadShares(this.document().id);
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.shareError.set(
            getHomeErrorMessage(error, "The document could not be shared."),
          );
        },
      });
  }

  protected revoke(share: DocumentShare): void {
    if (
      !window.confirm(`Revoke access for ${share.sharedWith.email}?`)
    ) {
      return;
    }

    const documentId = this.document().id;
    this.shareError.set(null);
    this.documentsApi
      .revokeShare(documentId, share.sharedWith.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.shareMessage.set("Document access revoked.");
          this.loadShares(documentId);
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.shareError.set(
            getHomeErrorMessage(error, "Access could not be revoked."),
          );
        },
      });
  }

  private loadShares(documentId: number): void {
    const requestId = ++this.shareRequestId;
    this.isLoadingShares.set(true);
    this.documentsApi
      .getDocumentShares(documentId)
      .pipe(
        finalize(() => {
          if (requestId === this.shareRequestId) {
            this.isLoadingShares.set(false);
          }
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (shares) => {
          if (requestId === this.shareRequestId) {
            this.shares.set(shares);
          }
        },
        error: (error: unknown) => {
          if (requestId === this.shareRequestId) {
            this.shareError.set(
              getHomeErrorMessage(
                error,
                "Sharing information could not be loaded.",
              ),
            );
          }
        },
      });
  }
}
