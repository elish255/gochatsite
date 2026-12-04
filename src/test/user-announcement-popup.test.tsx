import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { UserAnnouncementPopup } from "@/components/gochati/UserAnnouncementPopup";

afterEach(() => {
  cleanup();
});

it("shows the targeted announcement with its VIP payment action", () => {
  render(
    <UserAnnouncementPopup
      notification={{ id: "n1", title: "Ofa ya VIP", message: "Lipa ili uwe VIP.", payment_amount: 35500 }}
      onDismiss={vi.fn()}
    />,
  );

  expect(screen.getByRole("dialog")).toHaveTextContent("Ofa ya VIP");
  expect(screen.getByText("Lipa ili uwe VIP.")).toBeInTheDocument();
  expect(screen.getByText("TZS 35,500")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Lipa sasa — TZS 35,500" })).toBeInTheDocument();
});

it("hides the payment action when the announcement has no amount", () => {
  render(
    <UserAnnouncementPopup
      notification={{ id: "n2", title: "Habari", message: "Karibu.", payment_amount: null }}
      onDismiss={vi.fn()}
    />,
  );

  expect(screen.queryByRole("button", { name: /Lipa sasa/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Funga" })).toBeInTheDocument();
});

it("dismisses the announcement by its id when closed", async () => {
  const onDismiss = vi.fn().mockResolvedValue(undefined);
  render(
    <UserAnnouncementPopup
      notification={{ id: "n3", title: "Habari", message: "Karibu.", payment_amount: null }}
      onDismiss={onDismiss}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Funga" }));

  await waitFor(() => expect(onDismiss).toHaveBeenCalledWith("n3"));
});
