const Orange = () => <b className="text-orange-700 dark:text-orange-400">orange</b>;
const Green = () => <b className="text-green-700 dark:text-green-400">green</b>;

// What to do once a point is selected. On the outermost circle there is no vector at r + 1.
export const DragHint = ({ isOuter }: { isOuter: boolean }) => isOuter
  ? <>Drag the <Green /> glowing vector to your point for ∇<sub>θ</sub>. For ∇<sub>r</sub>, pick a point on an inner circle.</>
  : <>Drag a glowing vector to your point: <Orange /> for ∇<sub>r</sub>, <Green /> for ∇<sub>θ</sub>.</>;
