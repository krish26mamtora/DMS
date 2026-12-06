import { HttpErrorResponse } from "@angular/common/http";
import { Component, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { finalize } from "rxjs";
import { AuthService, Credentials } from "../../core/services/auth.service";

type AuthMode = "login" | "register";

const getErrorMessage = (error: unknown): string => {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;

    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return body.message;
    }

    if (error.status === 0) {
      return "Could not connect to the server. Please try again.";
    }
  }

  return "Something went wrong. Please try again.";
};

@Component({
  selector: "app-auth-page",
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: "./auth-page.component.html",
  styleUrl: "./auth-page.component.scss",
})
export class AuthPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  readonly mode = signal<AuthMode>("login");
  readonly isSubmitting = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly form = this.formBuilder.nonNullable.group({
    email: [
      "",
      [Validators.required, Validators.email, Validators.maxLength(191)],
    ],
    password: ["", [Validators.required]],
  });

  constructor() {
    this.route.data.pipe(takeUntilDestroyed()).subscribe((data) => {
      this.mode.set(data["mode"] === "register" ? "register" : "login");
      this.submitError.set(null);
      this.form.controls.password.setValidators(
        this.mode() === "register"
          ? [Validators.required, Validators.minLength(8)]
          : [Validators.required],
      );
      this.form.controls.password.updateValueAndValidity({
        emitEvent: false,
      });
    });
  }

  submit(): void {
    this.submitError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const credentials: Credentials = {
      email: this.form.controls.email.value.trim(),
      password: this.form.controls.password.value,
    };
    const request =
      this.mode() === "register"
        ? this.auth.register(credentials)
        : this.auth.login(credentials);

    this.isSubmitting.set(true);
    request.pipe(finalize(() => this.isSubmitting.set(false))).subscribe({
      next: () => {
        void this.router.navigateByUrl("/home");
      },
      error: (error: unknown) => {
        this.submitError.set(getErrorMessage(error));
      },
    });
  }
}
