import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
    title: "Privacy Policy",
    description: "What Blogino stores, why it stores it, and how to remove it.",
};

const UPDATED = "2 December 2025";

export default function PrivacyPage() {
    return (
        <div className="mx-auto max-w-3xl px-4 py-14 md:px-6 md:py-20">
            <p className="eyebrow">Legal</p>
            <h1 className="display mt-3 text-4xl md:text-5xl">Privacy Policy</h1>
            <p className="mt-4 text-sm text-muted-foreground">Last updated {UPDATED}</p>

            <div className="prose prose-neutral mt-10 max-w-none dark:prose-invert">
                <p>
                    This policy describes exactly what Blogino stores. There is no
                    third-party analytics, advertising or tracking script on this
                    site.
                </p>

                <h2>What we store</h2>
                <ul>
                    <li>
                        <strong>Account details</strong> — your first and last name,
                        email address, a bcrypt hash of your password (never the
                        password itself), your role and an optional profile picture.
                    </li>
                    <li>
                        <strong>Session cookie</strong> — a signed, httpOnly cookie
                        named <code>auth_token</code> that keeps you signed in. It
                        expires after one day, or after 30 days if you choose
                        “keep me signed in”.
                    </li>
                    <li>
                        <strong>Your content</strong> — articles, comments, likes and
                        saved articles, stored with timestamps.
                    </li>
                    <li>
                        <strong>Article views</strong> — an anonymous row per view so
                        authors can see which pieces are read. View rows are not
                        linked to your account.
                    </li>
                    <li>
                        <strong>Newsletter</strong> — if you subscribe, your email
                        address, and nothing else.
                    </li>
                </ul>

                <h2>Cookies</h2>
                <p>
                    We set two cookies: <code>auth_token</code> for your session and{" "}
                    <code>theme</code> to remember light or dark appearance. Neither
                    is used for advertising.
                </p>

                <h2>Images you upload</h2>
                <p>
                    Cover images and profile pictures are stored with our file
                    storage provider when it is configured. Uploaded files are served
                    publicly by URL, so don’t upload anything private.
                </p>

                <h2>Retention and deletion</h2>
                <p>
                    Your content stays until you delete it or ask us to close your
                    account. Deleting an account removes your articles’ authorship
                    association and your personal data, subject to backup rotation.
                </p>

                <h2>Your choices</h2>
                <p>
                    You can edit your name, email, password and picture from your
                    dashboard at any time, and unsubscribe from the newsletter by
                    contacting us.
                </p>

                <h2>Contact</h2>
                <p>
                    Privacy questions?{" "}
                    <Link href="/contact-me">Get in touch</Link>.
                </p>
            </div>
        </div>
    );
}
