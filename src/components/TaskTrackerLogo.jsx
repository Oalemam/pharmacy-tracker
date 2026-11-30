export default function TaskTrackerLogo({ className = "w-8 h-8", alt = "Pharmacy Tracker" }) {
  return (
    <img
      src="/tick-logo.png"
      alt={alt}
      className={`object-contain select-none ${className}`}
    />
  );
}
