import { Component, inject, OnInit, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { finalize } from "rxjs";
import { AuthService } from "../../core/services/auth.service";

@Component({
  selector: "app-home-page",
  imports: [RouterLink],
  templateUrl: "./home-page.component.html",
  styleUrl: "./home-page.component.scss",
})
export class HomePageComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly isLoading = signal(true);

  ngOnInit(): void {
    this.auth
      .getCurrentUser()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        error: () => {
          this.auth.logout();
          void this.router.navigateByUrl("/login");
        },
      });
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl("/login");
  }
}
