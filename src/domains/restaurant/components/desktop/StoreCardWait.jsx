// PC 목록에서 식당 카드가 올 자리 (RestaurantCard와 같은 칸)
export default function StoreCardWait() {
  return (
    <div className="r-card d-card-wait" aria-hidden="true">
      <span className="skeleton wait-dot" />
      <div className="wait-text"><span className="skeleton wait-line wait-line--title" /><span className="skeleton wait-line wait-line--long" /></div>
      <span className="skeleton wait-line wait-line--short" />
    </div>
  )
}
