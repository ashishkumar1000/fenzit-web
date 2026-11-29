import { describe, expect, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { ReviewPager } from "./ReviewPager";

function mount(page = 2, onPage: (page: number) => void = () => undefined) {
  render(<ReviewPager page={page} pageCount={3} from={26} to={50} total={61} onPage={onPage} />);
}

describe("ReviewPager", () => {
  test("states the exact rows on show and the page of pages", () => {
    mount();
    expect(screen.getByText("Showing rows 26–50 of 61")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });

  test("previous is disabled on the first page", () => {
    mount(1);
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled();
  });

  test("next is disabled on the last page", () => {
    mount(3);
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  test("the arrows ask for a real page", () => {
    const asked: number[] = [];
    mount(2, (page) => asked.push(page));
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(asked).toEqual([1, 3]);
  });
});
