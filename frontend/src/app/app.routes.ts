import { Routes } from "@angular/router";
import { authGuard } from "./core/guards/auth.guard";
import { AuthPageComponent } from "./features/auth/auth-page.component";
import { HomePageComponent } from "./features/home/home-page.component";

export const routes: Routes = [
  { path: "", pathMatch: "full", redirectTo: "login" },
  {
    path: "login",
    component: AuthPageComponent,
    data: { mode: "login" },
  },
  {
    path: "register",
    component: AuthPageComponent,
    data: { mode: "register" },
  },
  {
    path: "home",
    component: HomePageComponent,
    canActivate: [authGuard],
  },
  { path: "**", redirectTo: "login" },
];
