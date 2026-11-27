import { useLayoutEffect } from 'react';
import { useParams } from 'react-router-dom';
import Header from '../components/Header.jsx';
import Hero from '../components/Hero.jsx';
import QuoteForm from '../components/QuoteForm.jsx';
import Footer from '../components/Footer.jsx';
import WhatsAppButton from '../components/WhatsAppButton.jsx';
import StickyBar from '../components/StickyBar.jsx';
import Seo from '../components/Seo.jsx';
import { landingPages } from '../content/site.js';
import { viewerStore } from '../lib/viewerStore.js';
import NotFound from './NotFound.jsx';

/** Focused ad landing page: hero + 3D viewer preselected + quote form right below. */
export default function LandingPage() {
  const { slug } = useParams();
  const lp = landingPages[slug];

  useLayoutEffect(() => {
    if (lp) viewerStore.set({ model: lp.model, blueprint: false });
  }, [lp]);

  if (!lp) return <NotFound />;

  return (
    <>
      <Seo title={lp.title} description={lp.description} path={`/lp/${slug}`} localBusiness />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" className="lp">
        <Hero headline={lp.headline} lead={lp.lead} benefits={lp.benefits} secondary={false} />
        <QuoteForm defaultJob={lp.jobType} defaultShopType={lp.shopType || ''} key={slug} compact />
      </main>
      <Footer />
      <WhatsAppButton />
      <StickyBar key={`bar-${slug}`} />
    </>
  );
}
