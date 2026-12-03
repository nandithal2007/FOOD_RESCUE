import React from 'react';
import Banner from '../../component/Banner/Banner';
import HowItWork from '../../component/HowItWork/HowItWork';
import Benifit from '../../component/Benefit/Benifit';
import FeaturedFoods from '../../component/FeaturedFood/FeaturedFoods';

const Home = () => {
    return (
        <>
        <Banner></Banner>
        <FeaturedFoods></FeaturedFoods>
        <HowItWork></HowItWork>
        <Benifit></Benifit>
        </>
    );
};

export default Home;