import Header from '../components/Header.jsx';
import Hero from '../components/Hero.jsx';
import Walkthrough from '../components/Walkthrough.jsx';
import Services from '../components/Services.jsx';
import RackConfigurator from '../components/RackConfigurator.jsx';
import Process from '../components/Process.jsx';
import ProjectsGallery from '../components/ProjectsGallery.jsx';
import GallerySection from '../components/GallerySection.jsx';
import QuoteForm from '../components/QuoteForm.jsx';
import Footer from '../components/Footer.jsx';
import WhatsAppButton from '../components/WhatsAppButton.jsx';
import StickyBar from '../components/StickyBar.jsx';
import Seo from '../components/Seo.jsx';
import { seo } from '../content/site.js';

export default function Home() {
  return (
    <>
      <Seo title={seo.home.title} description={seo.home.description} path="/" localBusiness />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header home />
      <main id="main">
        <Hero showcase />
        <Services />
        <ProjectsGallery />
        <GallerySection />
        <Walkthrough />
        <RackConfigurator />
        <Process />
        <QuoteForm />
      </main>
      <Footer />
      <WhatsAppButton />
      <StickyBar />
    </>
  );
}
