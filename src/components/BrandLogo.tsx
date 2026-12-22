import logoIcon from '../assets/logo-ikon.svg';

export function BrandLogo({ plain = false }: { plain?: boolean }) {
  return (
    <div
      className="logo"
      style={plain ? { boxShadow: 'none', background: 'transparent', paddingLeft: 0 } : undefined}
    >
      <span className="lm">
        <img src={logoIcon} alt="" width={28} height={28} />
      </span>
      Şarj Takip
    </div>
  );
}
