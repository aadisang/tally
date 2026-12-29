import { useAppAuth } from "../components/auth/auth-boundary";

export default function SignInRoute() {
  return useAppAuth().screen;
}
