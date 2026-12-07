import { ShopProvider } from "../contexts/ShopContext";
import { Layout } from "./components/Layout";

export default function App() {
  return (
    <ShopProvider>
      <Layout />
    </ShopProvider>
  );
}
