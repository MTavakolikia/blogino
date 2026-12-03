"use client";

import { ArrowDown } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function StartReadingButton() {
    const scrollToLatest = () => {
        document
            .getElementById("latest")
            ?.scrollIntoView({ behavior: "smooth" });
    };

    return (
        <Button size="lg" onClick={scrollToLatest}>
            Start reading <ArrowDown className="h-4 w-4" />
        </Button>
    );
}
