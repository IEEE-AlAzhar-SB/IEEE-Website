import { formatDraftRelativeTime } from "../lib/formDraftStorage";

interface FormDraftBannerProps {
  savedAt: number;
  onRestore: () => void;
  onDiscard: () => void;
}

/**
 * Inline notification shown when a saved localStorage draft is found,
 * letting the user restore their previous answers or discard the draft.
 */
const FormDraftBanner = ({
  savedAt,
  onRestore,
  onDiscard,
}: FormDraftBannerProps) => {
  return (
    <div
      role="status"
      className="bg-[#05568D]/5 border border-[#05568D]/20 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6"
    >
      <div>
        <p className="text-sm font-semibold text-gray-800">
          Saved progress found
        </p>
        <p className="text-xs text-gray-600 mt-0.5">
          You have an unfinished draft from {formatDraftRelativeTime(savedAt)}.
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onDiscard}
          className="text-gray-600 hover:text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-full text-sm font-medium transition"
        >
          Discard
        </button>
        <button
          type="button"
          onClick={onRestore}
          className="bg-[#05568D] text-white hover:bg-[#033e66] px-4 py-1.5 rounded-full text-sm font-semibold transition"
        >
          Continue
        </button>
      </div>
    </div>
  );
};

export default FormDraftBanner;
