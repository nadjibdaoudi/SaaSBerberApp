import { Login } from "./Login";

interface RegisterProps {
  onNavigate?: (page: string) => void;
}

export function Register({ onNavigate }: RegisterProps) {
  return <Login initialMode="signup" onNavigate={onNavigate} />;
}
