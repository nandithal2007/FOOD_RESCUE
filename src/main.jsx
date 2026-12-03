import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

import {
  
  RouterProvider,
} from "react-router";
import { router } from './component/Route/Route.jsx';
import AuthProvider from './Context/AuthProvider.jsx';
import FoodRescueProvider from './Context/FoodRescueContext.jsx';
import { ToastContainer } from 'react-toastify';

import {
  
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'

const queryClient = new QueryClient()



createRoot(document.getElementById('root')).render(
  <StrictMode>

    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <FoodRescueProvider>
          <RouterProvider router={router} />
          <ToastContainer />
        </FoodRescueProvider>
    </AuthProvider>
    </QueryClientProvider>
    
  </StrictMode>,
)
