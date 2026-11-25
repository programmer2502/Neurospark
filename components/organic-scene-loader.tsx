"use client";

import dynamic from "next/dynamic";

const OrganicScene = dynamic(() => import("@/components/organic-scene"), {
  ssr: false,
  loading: () => <div className="organic-scene" aria-hidden="true"><div className="feature-orb" /></div>,
});

export default OrganicScene;