import { redirect } from "next/navigation";

/** Friendly alias for the conventional spelling. */
export default function ForgotPasswordAlias() {
    redirect("/forget-password");
}
