export const metadata = { title: "홈" };

import "../components/home-dashboard.css";
import HomeDashboard from "../components/home-dashboard";
import { requireAccount } from "../components/server-session";

export default async function HomePage() {
  await requireAccount("student");
  return <HomeDashboard />;
}
