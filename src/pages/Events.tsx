import { useMemo, useState } from "react";
import { useEventYearsQuery, useEventsQuery } from "../hooks";
import type { EventsYearFilter } from "../service/events";
import { Section, CardEvent } from "../components";

const formatEventDate = (
  startDate: string,
  endDate?: string,
  year?: number | "unknown",
) => {
  if (year === "unknown" || !startDate) return "Date TBD";

  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return "Date TBD";

  const end = endDate ? new Date(endDate) : null;
  const endLabel =
    end && !Number.isNaN(end.getTime()) ? end.toLocaleDateString() : "TBD";

  return `${start.toLocaleDateString()} - ${endLabel}`;
};

type YearSelection = number | "all" | "unknown";

const Events = () => {
  const [selectedYear, setSelectedYear] = useState<YearSelection | null>(null);

  const {
    data: yearsData,
    isLoading: isYearsLoading,
  } = useEventYearsQuery();

  // Before the years list arrives, ask the server for the latest year to avoid
  // rendering the wrong list. Once it arrives, default to the latest numeric
  // year (or "all" if there are no dated events). If the years request fails,
  // fall back to "all".
  const effectiveFilter: EventsYearFilter =
    selectedYear ??
    (yearsData
      ? (yearsData.years[0] ?? "all")
      : isYearsLoading
        ? "latest"
        : "all");

  const {
    data: events,
    isLoading: isEventsLoading,
    error: eventsError,
  } = useEventsQuery(effectiveFilter);

  // Format dates once per payload instead of on every render.
  const renderedEvents = useMemo(
    () =>
      events?.map((event) => ({
        event,
        date: formatEventDate(event.startDate, event.endDate, event.year),
      })) ?? [],
    [events],
  );

  const yearOptions: { value: YearSelection; label: string }[] = [];
  if (yearsData) {
    yearsData.years.forEach((year) => {
      yearOptions.push({ value: year, label: String(year) });
    });
    yearOptions.push({ value: "all", label: "All" });
    if (yearsData.hasUnknown) {
      yearOptions.push({ value: "unknown", label: "Unknown" });
    }
  }

  const isLoading = isYearsLoading || isEventsLoading;

  return (
    <div className="w-full min-h-screen bg-white">
      {/* Top Header Section */}
      <Section
        text={`We Are IEEE\nThe Heart of Student Tech`}
        additionalText="A community of tech enthusiasts driving innovation"
      />

      {/* Main Title Section */}
      <div className="px-4 sm:px-10 py-1 mt-8 container mx-auto">
        <h2 className="flex flex-col lg:flex-row items-start lg:items-center text-xl sm:text-2xl font-bold gap-3 lg:gap-4 mb-8 leading-relaxed">
          <span className="bg-red-600 text-white px-3 py-1.5 rounded-tr-2xl rounded-br-2xl text-sm sm:text-base whitespace-nowrap shadow-sm">
            Our Events
          </span>
          <span className="text-[#1A1A1A] text-base sm:text-lg font-medium">
            Dive into a variety of events that fuel learning, creativity, and
            discovery.
          </span>
        </h2>
      </div>

      {/* Year Filter */}
      {yearOptions.length > 0 && (
        <div className="px-4 sm:px-6 lg:px-10 container mx-auto mb-8">
          <div
            role="group"
            aria-label="Filter events by year"
            className="flex flex-wrap items-center gap-2"
          >
            {yearOptions.map(({ value, label }) => {
              const isActive = effectiveFilter === value;
              return (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedYear(value)}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-red-600 text-white shadow-sm"
                      : "bg-[#acabab30] text-[#1A1A1A] hover:bg-gray-200"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Events Grid Container */}
      <div className="px-4 sm:px-6 lg:px-10 grid grid-cols-1 md:grid-cols-2 gap-6 container mx-auto mb-12">
        {isLoading && (
          <p className="col-span-full text-center py-12 text-gray-500">
            Loading events...
          </p>
        )}

        {!isLoading && eventsError && (
          <p
            role="alert"
            className="col-span-full text-center py-12 text-red-600"
          >
            Failed to load events. Please try again later.
          </p>
        )}

        {!isLoading && !eventsError && renderedEvents.length === 0 && (
          <p className="col-span-full text-center py-12 text-gray-500">
            {effectiveFilter === "all"
              ? "No events found."
              : "No events found for this year."}
          </p>
        )}

        {!isLoading &&
          !eventsError &&
          renderedEvents.map(({ event, date }, index) => {
            const count = renderedEvents.length;
            const isFirst = index === 0;
            const isLast = index === count - 1;
            const isOrphan =
              isLast && (count - 1) % 2 === 1 && count > 1;
            const isFullWidth = isFirst || isOrphan;
            return (
              <div
                key={event._id}
                className={`${isFullWidth ? "md:col-span-2 w-full" : ""}`}
              >
                <CardEvent
                  id={event._id}
                  slug={event.slug?.current}
                  image={event.coverImage?.asset?.url ?? ""}
                  title={event.title}
                  text={event.subtitle ?? ""}
                  date={date}
                  location={event.location ?? ""}
                  className={`${isFullWidth ? "grid grid-cols-1 lg:grid-cols-2 lg:max-w-none" : ""}`}
                />
              </div>
            );
          })}
      </div>
    </div>
  );
};

export default Events;
