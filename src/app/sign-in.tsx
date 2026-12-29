import { useAppAuth } from "../components/auth-boundary";

export default function SignInRoute() {
  return useAppAuth().screen;
}
