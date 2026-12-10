import { Link } from "react-router";
import { Brand } from "../components/common";
import { IsoSvg } from "../iso/IsoSvg";
import { emptyScene } from "../iso/scenes";

const EMPTY = emptyScene();

export function NotFound() {
  return (
    <main className="wrap app-main">
      <Brand />
      <div className="empty">
        <IsoSvg scene={EMPTY} />
        <h1 className="section-h">Halaman ini tidak ada</h1>
        <p>Alamatnya mungkin salah ketik atau halamannya sudah dipindah.</p>
        <Link className="btn btn-primary" to="/">
          Ke beranda
        </Link>
      </div>
    </main>
  );
}
