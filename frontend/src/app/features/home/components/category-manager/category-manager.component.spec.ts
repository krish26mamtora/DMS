import { TestBed } from "@angular/core/testing";
import { of } from "rxjs";
import { vi } from "vitest";
import {
  DocumentCategory,
  DocumentService,
} from "../../../../core/services/document.service";
import { CategoryManagerComponent } from "./category-manager.component";

describe("CategoryManagerComponent", () => {
  const contracts: DocumentCategory = { id: 4, name: "Contracts" };
  const api = {
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.createCategory.mockReturnValue(of(contracts));
    api.updateCategory.mockReturnValue(of({ id: 4, name: "Legal" }));

    await TestBed.configureTestingModule({
      imports: [CategoryManagerComponent],
      providers: [{ provide: DocumentService, useValue: api }],
    }).compileComponents();
  });

  it("creates a category and emits the result", () => {
    const fixture = TestBed.createComponent(CategoryManagerComponent);
    fixture.componentRef.setInput("categories", []);
    let saved: { category: DocumentCategory; created: boolean } | undefined;
    fixture.componentInstance.saved.subscribe((event) => (saved = event));
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      "#category-name",
    ) as HTMLInputElement;
    input.value = "Contracts";
    input.dispatchEvent(new Event("input"));
    fixture.detectChanges();
    fixture.nativeElement.querySelector("form").dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );

    expect(api.createCategory).toHaveBeenCalledWith("Contracts");
    expect(saved).toEqual({ category: contracts, created: true });
  });

  it("updates the selected category name", () => {
    const fixture = TestBed.createComponent(CategoryManagerComponent);
    fixture.componentRef.setInput("categories", [contracts]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector(".edit-button").click();
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      "#category-name",
    ) as HTMLInputElement;
    input.value = "Legal";
    input.dispatchEvent(new Event("input"));
    fixture.detectChanges();
    fixture.nativeElement.querySelector("form").dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );

    expect(api.updateCategory).toHaveBeenCalledWith(4, "Legal");
  });
});
