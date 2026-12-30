import { createRootRoute, Outlet } from "@tanstack/react-router";
import Footer from "@/client/components/Footer";
import Header from "@/client/components/Header";

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#18233d]">
      <Header />
      <div className="flex-1">
        <Outlet />
      </div>
      <Footer />
    </div>
  );
}
