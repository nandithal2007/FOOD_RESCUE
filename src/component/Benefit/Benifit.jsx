import React from "react";
import { Link } from "react-router";
import { FaRoute, FaSeedling } from "react-icons/fa";

const Benifit = () => {
  return (
    <section className="relative overflow-hidden border-y border-[#D4A359]/15 bg-[#10231D] py-20 sm:py-24">
      <div className="pointer-events-none absolute -right-32 top-0 h-96 w-96 rounded-full bg-[#D4A359]/[0.05] blur-3xl" />
      <div className="responsive relative">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E5B869]">
            One network, two ways to help
          </p>
          <h2 className="mt-4 text-4xl text-[#F5F3EE] sm:text-5xl">
            Every good meal deserves a next stop.
          </h2>
          <p className="mt-4 leading-7 text-[#A8B8B2]">
            FoodRescue brings surplus donors and local organizations together
            with a shared, transparent handoff.
          </p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-2">
          <article className="group relative min-h-[330px] overflow-hidden rounded-[1.7rem] border border-[#D4A359]/20 bg-[#183029] p-7 sm:p-9">
            <img
              src="https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1200&q=85"
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-25 transition duration-500 group-hover:scale-105 group-hover:opacity-35"
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#FFFFFF]/95 via-[#FFFFFF]/80 to-transparent" />
            <div className="relative max-w-md">
              <span className="inline-grid h-11 w-11 place-items-center rounded-full border border-[#D4A359]/30 bg-[#D4A359]/10 text-xl text-[#E5B869]">
                <FaSeedling aria-hidden="true" />
              </span>
              <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-[#E5B869]">
                For food donors
              </p>
              <h3 className="mt-2 text-3xl text-[#F5F3EE] sm:text-4xl">
                Make surplus count.
              </h3>
              <p className="mt-3 max-w-sm leading-6 text-[#C2CEC8]">
                Restaurants, hostels, events, and households can list available
                portions and follow each donation's progress.
              </p>
              <Link
                to="/addfood"
                className="btn primary mt-6 rounded-full border-none px-5 font-bold"
              >
                Enter donor portal <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>

          <article className="group relative min-h-[330px] overflow-hidden rounded-[1.7rem] border border-[#D4A359]/20 bg-[#183029] p-7 sm:p-9">
            <img
              src="https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1200&q=85"
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-25 transition duration-500 group-hover:scale-105 group-hover:opacity-35"
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#FFFFFF]/95 via-[#FFFFFF]/80 to-transparent" />
            <div className="relative max-w-md">
              <span className="inline-grid h-11 w-11 place-items-center rounded-full border border-[#D4A359]/30 bg-[#D4A359]/10 text-xl text-[#E5B869]">
                <FaRoute aria-hidden="true" />
              </span>
              <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-[#E5B869]">
                For NGOs & volunteers
              </p>
              <h3 className="mt-2 text-3xl text-[#F5F3EE] sm:text-4xl">
                Turn a match into a meal.
              </h3>
              <p className="mt-3 max-w-sm leading-6 text-[#C2CEC8]">
                Review priority proposals, assign delivery people, and record
                the shortest simulated route and handoff.
              </p>
              <p className="mt-3 text-xs leading-5 text-[#A8B8B2]">
                Dijkstra routing · min-heap urgency · split-capacity matching
              </p>
              <Link
                to="/ngo"
                className="btn btn-outline mt-5 rounded-full px-5 font-bold"
              >
                Enter NGO portal <span aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};

export default Benifit;
