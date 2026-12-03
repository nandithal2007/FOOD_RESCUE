import React from "react";
import { Link } from "react-router";
import { motion as Motion } from "motion/react";
import { useFoodRescue } from "../../Context/useFoodRescue";

const Banner = () => {
  const { mode } = useFoodRescue();
  const isDonor = mode === "donor";

  return (
    <section className="rescue-hero relative overflow-hidden px-5 pb-12 pt-28 sm:pt-32 lg:min-h-[590px] lg:pb-10">
      <div className="rescue-hero-shape pointer-events-none absolute right-[-17%] top-[-33%] hidden h-[870px] w-[870px] rounded-full lg:block" />
      <div className="responsive relative grid items-center gap-8 lg:min-h-[500px] lg:grid-cols-[1fr_0.95fr] lg:gap-8">
        <Motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="relative z-10 max-w-2xl py-8 lg:py-12"
        >
          <p className="mb-5 text-xs font-bold uppercase tracking-[0.18em] text-[#92720D]">
            Food rescue · RVCE, Bengaluru
          </p>
          <h1 className="rescue-hero-title text-5xl font-bold leading-[1.05] sm:text-6xl lg:text-[4.5rem]">
            <span className="block">
              <span>Food</span> <em>Rescue</em>
            </span>
            <em className="block">Surplus Meals</em>
          </h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-[#374151] sm:text-lg">
            Rescuing fresh surplus meals near RVCE, Bengaluru before waste.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {isDonor ? (
              <>
                <Link
                  to="/addfood"
                  className="rescue-button rescue-button-primary inline-flex min-h-12 items-center justify-center rounded-full px-6 text-sm font-bold"
                >
                  Donate Food <span className="ml-2" aria-hidden="true">→</span>
                </Link>
                <Link
                  to="/managefood"
                  className="rescue-button rescue-button-dark inline-flex min-h-12 items-center justify-center rounded-full px-6 text-sm font-semibold"
                >
                  Donation History
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/avlailablefood"
                  className="rescue-button rescue-button-primary inline-flex min-h-12 items-center justify-center rounded-full px-6 text-sm font-bold"
                >
                  Rescue Feed <span className="ml-2" aria-hidden="true">→</span>
                </Link>
                <Link
                  to="/ngo"
                  className="rescue-button rescue-button-dark inline-flex min-h-12 items-center justify-center rounded-full px-6 text-sm font-semibold"
                >
                  NGO Dashboard
                </Link>
              </>
            )}
          </div>
        </Motion.div>

        <div className="rescue-hero-visual relative mx-auto flex min-h-[330px] w-full max-w-[530px] items-center justify-center sm:min-h-[430px] lg:min-h-[510px]">
          <div className="rescue-hero-mobile-shape absolute inset-x-[-10%] top-[12%] h-[76%] rounded-[48%] lg:hidden" />
          <div className="rescue-plate-wrap relative h-[290px] w-[290px] rounded-full p-2 sm:h-[390px] sm:w-[390px] lg:h-[420px] lg:w-[420px]">
            <img
              src="https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1400&q=90"
              alt="Overhead view of a colorful fresh meal with vegetables, herbs, and lime"
              className="h-full w-full rounded-full object-cover"
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
          </div>
          <div className="rescue-hero-sticker absolute bottom-[8%] left-[1%] hidden rounded-full px-4 py-3 text-xs font-semibold sm:block lg:bottom-[12%] lg:left-[-2%]">
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#6A8C45]" />
            Good food, shared locally
          </div>
        </div>
      </div>
    </section>
  );
};

export default Banner;
