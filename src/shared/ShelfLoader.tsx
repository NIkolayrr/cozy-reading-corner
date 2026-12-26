import '../../shelf-loader.css';

const captions = {
  shelf: <>Opening your <em>shelf</em></>,
  shared: <>Opening shared <em>bookshelf</em></>,
  wishlist: <>Opening <em>wishlist</em></>,
};

function OpenBook() {
  return (
    <svg className="loader-book" aria-hidden="true" viewBox="0 0 280 200" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id="loader-paper" x2="1" y2="0">
          <stop stopColor="#b97943" />
          <stop offset=".08" stopColor="#f8d59b" />
          <stop offset=".38" stopColor="#fff2cf" />
          <stop offset="1" stopColor="#e9b879" />
        </linearGradient>
        <radialGradient id="loader-light">
          <stop stopColor="#ffcd75" stopOpacity=".46" />
          <stop offset="1" stopColor="#ffa754" stopOpacity="0" />
        </radialGradient>
        <path id="loader-star" d="M0-12C1-3 2-1 9 0 2 1 1 3 0 12-1 3-2 1-9 0-2-1-1-3 0-12Z" fill="#ffdf9a" />
        <g id="loader-page">
          <path d="M140 107Q166 82 224 87L245 153Q182 145 140 169Z" fill="url(#loader-paper)" stroke="#ffe0a2" />
          <path d="M150 111Q174 94 216 96L231 143Q188 141 150 157Z" stroke="#b8773b" opacity=".62" />
          <path d="M160 116Q176 106 207 106M161 123Q180 113 215 113M162 130Q180 120 217 120M163 137Q181 127 219 127M164 144Q180 136 196 135"
            stroke="#965127" strokeWidth="1.6" opacity=".48" />
        </g>
        <g id="loader-binding">
          <path d="M140 115Q171 92 233 96L257 167Q200 157 150 180Q144 184 140 184" fill="#74352e" stroke="#e8ad61" strokeWidth="2" />
          <path d="M140 110Q168 87 228 91L250 162Q185 154 140 177Z" fill="#af6839" stroke="#f0be79" />
          <path d="M144 172Q186 150 247 157M148 166Q188 147 244 154" stroke="#f4cb89" />
          <use href="#loader-page" />
        </g>
      </defs>
      <ellipse cx="140" cy="96" rx="116" ry="92" fill="url(#loader-light)" />
      <g className="loader-sparks">
        <use href="#loader-star" transform="translate(140 43) scale(1.55)" />
        <use href="#loader-star" transform="translate(94 60) scale(.7)" />
        <use href="#loader-star" transform="translate(188 54) scale(.85)" />
        <use href="#loader-star" transform="translate(165 24) scale(.4)" />
        <use href="#loader-star" transform="translate(66 72) scale(.38)" />
        <use href="#loader-star" transform="translate(213 69) scale(.46)" />
        <path d="M108 64l13 17m19-12v13m34-15-13 15m-43-42 2 3m39 4 3-4" stroke="#f9d79d" strokeWidth="1.6" />
      </g>
      <use href="#loader-binding" />
      <use href="#loader-binding" transform="translate(280 0) scale(-1 1)" />
      <use className="loader-turn" href="#loader-page" />
      <path d="M105 155Q112 157 122 161L111 195L105 186L94 190Z" fill="#9e3734" stroke="#d77e55" />
    </svg>
  );
}

export function ShelfLoader({ view = 'shelf' }: { view?: keyof typeof captions }) {
  return (
    <div className="shelf-loader" role="status" aria-atomic="true">
      <OpenBook />
      <p>{captions[view]}</p>
      <div className="loader-flourish" aria-hidden="true"><span /><span /><span /></div>
    </div>
  );
}
