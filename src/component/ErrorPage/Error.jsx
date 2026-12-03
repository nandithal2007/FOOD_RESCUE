import Lottie from 'lottie-react';
import React, { useContext, useEffect } from 'react';
import {
    isRouteErrorResponse,
    Link,
    Navigate,
    useLocation,
    useRouteError,
} from 'react-router';
import { AuthContext } from "../../Context/AuthContext";
import Error404 from "../../assets/Animation/Error404.json";

const Error = () => {
    const routeError = useRouteError();
    const { user } = useContext(AuthContext);
    const location = useLocation();
    const isNotFound =
        isRouteErrorResponse(routeError) && routeError.status === 404;
    const returnPath = user
        ? user.role === "ngo"
            ? "/ngo"
            : "/donor"
        : "/";
    const alreadyOnFallback = location.pathname === returnPath;

    useEffect(() => {
        if (!isNotFound) {
            console.error("FoodRescue route failed to render.", routeError);
        }
    }, [isNotFound, routeError]);

    if (!alreadyOnFallback) {
        return <Navigate replace to={returnPath} />;
    }

    return (
        <main className="secondary flex min-h-screen w-full flex-col items-center justify-center gap-3 px-5 text-center">
            {!isNotFound && (
                <Lottie animationData={Error404} loop={false} aria-hidden="true" />
            )}
            <h1 className="text-2xl font-bold">
                {isNotFound ? "Page not found" : "Dashboard temporarily unavailable"}
            </h1>
            <p className="max-w-lg text-sm text-[#59616A]">
                {isNotFound
                    ? "This address does not match a FoodRescue page."
                    : "An unexpected error occurred. Your FoodRescue data is saved; you can safely retry the dashboard."}
            </p>
            <Link
                className="btn border-none primary text-white text-sm font-bold"
                to={returnPath}
            >
                {returnPath === "/ngo"
                    ? "Back to NGO Dashboard"
                    : user
                        ? "Back to Donor Dashboard"
                        : "Back to Home"}
            </Link>
        </main>
    );
};

export default Error;