import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
    title: "Terms of Use",
    description: "The terms that apply when you read, write or comment on Blogino.",
};

const UPDATED = "2 December 2025";

export default function TermsPage() {
    return (
        <div className="mx-auto max-w-3xl px-4 py-14 md:px-6 md:py-20">
            <p className="eyebrow">Legal</p>
            <h1 className="display mt-3 text-4xl md:text-5xl">Terms of Use</h1>
            <p className="mt-4 text-sm text-muted-foreground">Last updated {UPDATED}</p>

            <div className="prose prose-neutral mt-10 max-w-none dark:prose-invert">
                <p>
                    Blogino is an independent publishing platform. These terms are
                    short on purpose: they describe what we ask of you and what you
                    can expect from us.
                </p>

                <h2>1. Your account</h2>
                <p>
                    You need an account to write, comment, save articles or use the
                    dashboard. Keep your password private, use an address you can
                    access, and give accurate details. You are responsible for
                    activity under your account.
                </p>

                <h2>2. What you publish</h2>
                <p>
                    You keep the copyright to what you write. By publishing an
                    article on Blogino you give us permission to display it on the
                    site, in our feeds and in search result metadata. Don’t publish
                    material you don’t have the rights to.
                </p>

                <h2>3. Editorial standards</h2>
                <p>
                    Editors may review, request changes to, publish, unpublish or
                    remove content. We remove material that is unlawful, harmful,
                    spam, or that infringes someone else’s rights.
                </p>

                <h2>4. Comments</h2>
                <p>
                    Comments may be held for moderation before they appear. Be
                    civil. We may remove comments and, for repeated abuse, suspend
                    accounts.
                </p>

                <h2>5. Availability</h2>
                <p>
                    Blogino is provided “as is”. We work to keep it available, but
                    we can’t promise uninterrupted service, and maintenance or a
                    database outage may make content temporarily unavailable.
                </p>

                <h2>6. Ending your use</h2>
                <p>
                    You can ask us to delete your account at any time. We may
                    suspend or close accounts that break these terms.
                </p>

                <h2>7. Contact</h2>
                <p>
                    Questions about these terms?{" "}
                    <Link href="/contact-me">Get in touch</Link>.
                </p>
            </div>
        </div>
    );
}
