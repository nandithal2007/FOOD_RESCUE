import React, { useContext } from 'react';

import { Navigate, useLocation } from 'react-router';
import { AuthContext } from '../../Context/AuthContext';

const PrivetRouter = ({ children }) => {
  const { user, loading } = useContext(AuthContext);
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center">
        <span
          className="loading loading-bars loading-xl text-[#D4A359]"
          aria-label="Restoring your FoodRescue session"
        />
      </div>
    );
  }
  if (!user) {
    return <Navigate replace state={{ from: location }} to="/login" />;
  }
  return children;
};

export default PrivetRouter;