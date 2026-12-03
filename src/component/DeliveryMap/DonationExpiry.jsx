import React, { useEffect, useState } from "react";

const describeTime = (milliseconds, expired) => {
  const totalSeconds = Math.floor(Math.abs(milliseconds) / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const value = days
    ? `${days}d ${hours}h`
    : hours
      ? `${hours}h ${minutes}m`
      : `${minutes}m ${seconds}s`;
  return expired ? `Expired ${value} ago` : `Expires in ${value}`;
};

const DonationExpiry = ({ expiresAt, compact = false }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const expiry = Date.parse(expiresAt);
  if (!Number.isFinite(expiry)) {
    return (
      <span className="badge badge-outline text-[#A8B8B2]">
        Expiry not specified
      </span>
    );
  }

  const expired = expiry <= now;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
        expired
          ? "border-red-300/30 bg-red-400/10 text-red-200"
          : "border-[#D4A359]/30 bg-[#D4A359]/[0.08] text-[#E5B869]"
      }`}
      aria-live={compact ? "off" : "polite"}
    >
      {expired ? "EXPIRED · " : ""}
      {describeTime(expiry - now, expired)}
    </span>
  );
};

export default DonationExpiry;
