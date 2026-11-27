import { Link } from 'react-router-dom';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import Seo from '../components/Seo.jsx';

export default function NotFound() {
  return (
    <>
      <Seo title="Page not found | Zentrix Fabrication" description="This page does not exist." noindex />
      <Header />
      <main id="main" className="section notfound">
        <div className="wrap">
          <p className="kicker label-mono">Error 404</p>
          <h1 className="section-title steel-text">Page not found</h1>
          <p className="lead">The page you are looking for does not exist or has moved.</p>
          <div className="cta-row">
            <Link className="btn btn-primary btn-lg" to="/">
              Go to home page
            </Link>
            <a className="btn btn-lg" href="/#quote">
              Get a quote
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
