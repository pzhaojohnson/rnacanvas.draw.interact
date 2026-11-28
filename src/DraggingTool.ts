import type { Nucleobase as Nucleobase_ } from '@rnacanvas/layout';

import { shift } from '@rnacanvas/draw.svg';

import { CoordinateSystem } from '@rnacanvas/draw.svg';

import { isSVGGraphicsElement } from '@rnacanvas/draw.svg';

import { distance } from '@rnacanvas/math';

export class DraggingTool {
  readonly #targetApp;

  /**
   * The most recent mouse down event.
   */
  #mouseDown?: MouseEvent;

  /**
   * The most recent mouse move event.
   */
  #mouseMove?: MouseEvent;

  /**
   * Keeps track of whether the mouse is down.
   */
  #mouseIsDown = false;

  /**
   * Set to `true` immediately after a mouse move event that initiates dragging of the selected elements.
   *
   * Set to `false` immediately after the conclusion of a drag action (e.g., after a mouse up event).
   */
  #dragged = false;

  /**
   * The vector to drag elements by.
   *
   * (To be updated each mouse move event.)
   */
  #dragVector = {
    x: 0,
    y: 0,
  };

  /**
   * Mappings from SVG element DOM nodes to selected drawing elements.
   *
   * (To be updated each drag action.)
   */
  #selectedBases?: Map<SVGGraphicsElement, Nucleobase>;
  #selectedOutlines?: Map<SVGGraphicsElement, Outline>;
  #selectedNumberings?: Map<SVGGraphicsElement, Numbering>;
  #selectedNumberingLines?: Map<SVGGraphicsElement, NumberingLine>;
  #selectedPrimaryBonds?: Map<SVGGraphicsElement, StraightBond>;
  #selectedSecondaryBonds?: Map<SVGGraphicsElement, StraightBond>;
  #selectedTertiaryBonds?: Map<SVGGraphicsElement, TertiaryBond>;
  #selectedStrungElements?: Map<SVGGraphicsElement, StrungElement>;

  /**
   * The index of the defining point to drag for tertiary bonds.
   *
   * (Drag the first control point by default.)
   */
  #tertiaryBondsDragIndex = 1;

  constructor(targetApp: App) {
    this.#targetApp = targetApp;

    window.addEventListener('mousedown', event => this.#handleMouseDown(event));

    window.addEventListener('mousemove', event => this.#handleMouseMove(event));

    window.addEventListener('mouseup', event => this.#handleMouseUp(event));
  }

  #handleMouseDown(event: MouseEvent): void {
    this.#mouseDown = event;

    this.#mouseIsDown = true;

    this.#dragged = false;

    this.#selectedBases = new Map(this.#targetApp.selectedBases.toArray().map(b => [b.domNode, b]));
    this.#selectedOutlines = new Map(this.#targetApp.selectedOutlines.toArray().map(o => [o.domNode, o]));
    this.#selectedNumberings = new Map(this.#targetApp.selectedNumberings.toArray().map(n => [n.domNode, n]));
    this.#selectedNumberingLines = new Map(this.#targetApp.selectedNumberingLines.toArray().map(nl => [nl.domNode, nl]));
    this.#selectedPrimaryBonds = new Map(this.#targetApp.selectedPrimaryBonds.toArray().map(pb => [pb.domNode, pb]));
    this.#selectedSecondaryBonds = new Map(this.#targetApp.selectedSecondaryBonds.toArray().map(sb => [sb.domNode, sb]));
    this.#selectedTertiaryBonds = new Map(this.#targetApp.selectedTertiaryBonds.toArray().map(tb => [tb.domNode, tb]));
    this.#selectedStrungElements = new Map(this.#targetApp.selectedStrungElements.toArray().map(se => [se.domNode, se]));
  }

  #handleMouseMove(event: MouseEvent): void {
    this.#mouseMove = event;

    if (!this.#mouseIsDown) {
      return;
    }

    if (!this.#mouseDown) {
      console.error("The most recent mouse down event wasn't registered.");
      return;
    }

    // don't drag elements when the `Shift` key is being held
    if (this.#mouseDown.shiftKey) {
      return;
    }

    if (!isSVGGraphicsElement(this.#mouseDown.target)) {
      return;
    }

    // either the user must have clicked on a selected element or the highlighting of a selected element
    if (
      !this.#targetApp.selectedSVGElements.has(this.#mouseDown.target)
      && !this.#targetApp.selectedElementHighlightings.domNode.contains(this.#mouseDown.target)
    ) {
      return;
    }

    this.#dragVector = {
      x: event.movementX / this.#targetApp.drawing.horizontalClientScaling,
      y: event.movementY / this.#targetApp.drawing.verticalClientScaling,
    };

    !this.#dragged ? this.#targetApp.beforeDragging() : {};

    // dragging of tertiary bonds takes precedence (when directly clicked on)
    if (this.#selectedTertiaryBonds?.has(this.#mouseDown.target)) {
      this.#handleTertiaryBondDirect(this.#mouseDown.target);
    } else {
      [...this.#targetApp.selectedSVGElements].forEach(ele => {
        if (this.#selectedBases?.has(ele)) {
          this.#handleBase(ele);
        } else if (this.#selectedOutlines?.has(ele)) {
          this.#handleOutline(ele);
        } else if (this.#selectedNumberings?.has(ele)) {
          this.#handleNumbering(ele);
        } else if (this.#selectedNumberingLines?.has(ele)) {
          this.#handleNumberingLine(ele);
        } else if (this.#selectedPrimaryBonds?.has(ele)) {
          this.#handleBond(ele, 'primary');
        } else if (this.#selectedSecondaryBonds?.has(ele)) {
          this.#handleBond(ele, 'secondary');
        } else if (this.#selectedTertiaryBonds?.has(ele)) {
          this.#handleBond(ele, 'tertiary');
        } else if (this.#selectedStrungElements?.has(ele)) {
          this.#handleStrungElement(ele);
        } else {
          this.#handleFloating(ele);
        }
      });
    }

    this.#dragged = true;
  }

  #handleBase(domNode: SVGGraphicsElement) {
    shift(domNode, this.#dragVector);
  }

  #handleOutline(domNode: SVGGraphicsElement) {
    let outline = this.#selectedOutlines?.get(domNode);

    if (!outline) {
      console.error(`Unable to find the outline corresponding to DOM node ${domNode}.`);
      return;
    }

    // let the outline be dragged with its owner base (if its owner base is already being dragged)
    if (this.#selectedBases?.has(outline.owner.domNode)) {
      return;
    }

    shift(outline.owner.domNode, this.#dragVector);
  }

  #handleNumbering(domNode: SVGGraphicsElement) {
    let numbering = this.#selectedNumberings?.get(domNode);

    if (!numbering) {
      console.error(`Unable to find the numbering corresponding to DOM node ${domNode}.`);
      return;
    }

    // let the numbering be dragged with its owner base (if its owner base is already being dragged)
    if (this.#selectedBases?.has(numbering.owner.domNode)) {
      return;
    }

    numbering.displacement.x += this.#dragVector.x;
    numbering.displacement.y += this.#dragVector.y;
  }

  #handleNumberingLine(domNode: SVGGraphicsElement) {
    let numberingLine = this.#selectedNumberingLines?.get(domNode);

    if (!numberingLine) {
      console.error(`Unable to find the numbering line corresponding to DOM node ${domNode}.`);
      return;
    }

    // let the numbering line be dragged with its owner numbering or connected base if either of them are already being dragged
    if (
      this.#selectedNumberings?.has(numberingLine.owner.domNode)
      || this.#selectedBases?.has(numberingLine.owner.owner.domNode)
    ) {
      return;
    }

    // dragging the connected base effectively drags the numbering line and owner numbering as well
    shift(numberingLine.owner.owner.domNode, this.#dragVector);
  }

  #handleBond(domNode: SVGGraphicsElement, type: 'primary' | 'secondary' | 'tertiary') {
    let selectedBonds = (
      type == 'primary' ? this.#selectedPrimaryBonds
      : type == 'secondary' ? this.#selectedSecondaryBonds
      : this.#selectedTertiaryBonds
    );

    let bond = selectedBonds?.get(domNode);

    if (!bond) {
      console.error(`Unable to find the ${type} bond corresponding to DOM node ${domNode}.`);
      return;
    }

    // let the bond be dragged with its owner bases if either of them are already being dragged
    if (this.#selectedBases?.has(bond.base1.domNode) || this.#selectedBases?.has(bond.base2.domNode)) {
      return;
    }

    // dragging its owner bases effectively drags the bond
    shift(bond.base1.domNode, this.#dragVector);
    shift(bond.base2.domNode, this.#dragVector);
  }

  #handleTertiaryBondDirect(domNode: SVGGraphicsElement) {
    let tertiaryBond = this.#selectedTertiaryBonds?.get(domNode);

    if (!tertiaryBond) {
      console.error(`Unable to find the tertiary bond corresponding to DOM node ${domNode}.`);
      return;
    }

    if (!this.#mouseMove) {
      console.error("The most recent mouse move event wasn't registered.");
      return;
    }

    let coordinateSystem = new CoordinateSystem(this.#targetApp.drawing.domNode);

    // the point in the drawing that dragging is happening from
    let dragPoint = {
      x: coordinateSystem.fromClientX(this.#mouseMove.clientX),
      y: coordinateSystem.fromClientY(this.#mouseMove.clientY),
    };

    // don't change which defining point is being dragged mid-dragging
    if (!this.#dragged) {
      let length = tertiaryBond.closestPoint(dragPoint).length;

      let ps = tertiaryBond.definingPoints.toArray();

      let anchored = ps.map(p => tertiaryBond.closestPoint(p));

      // sort by length distance
      let sorted = [...anchored].sort((p1, p2) => distance(p1.length, length) - distance(p2.length, length));

      this.#tertiaryBondsDragIndex = anchored.indexOf(sorted[0]);

      // just in case couldn't find the closest defining point (this is never expected to happen)
      this.#tertiaryBondsDragIndex = this.#tertiaryBondsDragIndex ?? 1;
    }

    tertiaryBond.drag(this.#dragVector.x, this.#dragVector.y, {
      // ensure that the desired defining point is dragged
      dragPoint: tertiaryBond.definingPoints.toArray()[this.#tertiaryBondsDragIndex],
    });
  }

  #handleStrungElement(domNode: SVGGraphicsElement) {
    let strungElement = this.#selectedStrungElements?.get(domNode);

    if (!strungElement) {
      console.error(`Unable to find the strung element corresponding to DOM node ${domNode}.`);
      return;
    }

    // don't drag (if its owner bond or either connected base are already being dragged)
    if (
      this.#selectedPrimaryBonds?.has(strungElement.owner.domNode)
      || this.#selectedSecondaryBonds?.has(strungElement.owner.domNode)
      || this.#selectedTertiaryBonds?.has(strungElement.owner.domNode)
      || this.#selectedBases?.has(strungElement.owner.base1.domNode)
      || this.#selectedBases?.has(strungElement.owner.base2.domNode)
    ) {
      return;
    }

    strungElement.drag(this.#dragVector.x, this.#dragVector.y);
  }

  #handleFloating(domNode: SVGGraphicsElement) {
    shift(domNode, this.#dragVector);
  }

  #handleMouseUp(event: MouseEvent): void {
    this.#mouseIsDown = false;

    this.#dragged ? this.#targetApp.afterDragging() : {};

    this.#dragged = false;

    this.#selectedBases = undefined;
    this.#selectedOutlines = undefined;
    this.#selectedNumberings = undefined;
    this.#selectedNumberingLines = undefined;
    this.#selectedPrimaryBonds = undefined;
    this.#selectedSecondaryBonds = undefined;
    this.#selectedTertiaryBonds = undefined;
    this.#selectedStrungElements = undefined;
  }
}

interface App {
  readonly drawing: Drawing;

  readonly selectedSVGElements: {
    [Symbol.iterator](): Iterator<SVGGraphicsElement>;

    has(ele: SVGGraphicsElement): boolean;
  };

  readonly selectedBases: {
    [Symbol.iterator](): Iterator<Nucleobase>;

    toArray(): Nucleobase[];
  };

  readonly selectedOutlines: {
    [Symbol.iterator](): Iterator<Outline>;

    toArray(): Outline[];
  };

  readonly selectedNumberings: {
    [Symbol.iterator](): Iterator<Numbering>;

    toArray(): Numbering[];
  };

  readonly selectedNumberingLines: {
    [Symbol.iterator](): Iterator<NumberingLine>;

    toArray(): NumberingLine[];
  };

  readonly selectedPrimaryBonds: {
    [Symbol.iterator](): Iterator<StraightBond>;

    toArray(): StraightBond[];
  };

  readonly selectedSecondaryBonds: {
    [Symbol.iterator](): Iterator<StraightBond>;

    toArray(): StraightBond[];
  };

  selectedTertiaryBonds: {
    [Symbol.iterator](): Iterator<TertiaryBond>;

    toArray(): TertiaryBond[];
  };

  readonly selectedStrungElements: {
    [Symbol.iterator](): Iterator<StrungElement>;

    toArray(): StrungElement[];
  };

  readonly selectedElementHighlightings: {
    /**
     * The DOM node containing all selected element highlightings.
     */
    readonly domNode: SVGGraphicsElement;
  };

  /**
   * Operations to be done before dragging elements (e.g., hiding element highlightings).
   */
  beforeDragging(): void;

  /**
   * Operations to be done after dragging elements (e.g., reshowing element highlightings).
   */
  afterDragging(): void;
}

/**
 * An RNAcanvas structure drawing.
 */
interface Drawing {
  /**
   * The SVG document corresponding to the drawing.
   */
  readonly domNode: SVGSVGElement;

  /**
   * The horizontal scaling factor from the drawing coordinate system to the client coodinate system.
   */
  readonly horizontalClientScaling: number;

  /**
   * The vertical scaling factor from the drawing coordinate system to the client coordinate system.
   */
  readonly verticalClientScaling: number;

  readonly tertiaryBonds: Iterable<TertiaryBond>;

  readonly strungElements: {
    toArray(): StrungElement[];
  }
}

interface Nucleobase extends Nucleobase_ {
  readonly domNode: SVGTextElement;
}

interface Outline {
  readonly domNode: SVGCircleElement;

  readonly owner: Nucleobase;
}

interface Numbering {
  readonly domNode: SVGTextElement;

  readonly owner: Nucleobase;

  displacement: {
    /**
     * Can be set to control displacement X component.
     */
    x: number;

    /**
     * Can be set to control displacement Y component.
     */
    y: number;
  }
}

interface NumberingLine {
  readonly domNode: SVGLineElement;

  readonly owner: Numbering;
}

interface StraightBond {
  readonly domNode: SVGLineElement;

  readonly base1: Nucleobase;
  readonly base2: Nucleobase;
}

interface TertiaryBond {
  readonly domNode: SVGGraphicsElement;

  readonly base1: Nucleobase;
  readonly base2: Nucleobase;

  readonly length: number;

  /**
   * Returns the closest point on a tertiary bond to a given point.
   */
  closestPoint(p: Point): {
    x: number;
    y: number;

    /**
     * The length along the tertiary bond that the closest point is at.
     */
    length: number;
  };

  /**
   * The points that define the path of a tertiary bond (in order).
   */
  readonly definingPoints: {
    toArray(): Point[];
  };

  drag(x: number, y: number, options?: { dragGroup?: Collection<SVGGraphicsElement>, dragPoint?: Point}): void;
}

interface StrungElement {
  readonly domNode: SVGGraphicsElement;

  /**
   * Assumed to be a bond here.
   */
  readonly owner: {
    readonly domNode: SVGGraphicsElement;

    readonly base1: Nucleobase;
    readonly base2: Nucleobase;
  };

  drag(x: number, y: number): void;
}

type Point = {
  x: number;
  y: number;
};

interface Collection<T> {
  has(item: T): boolean;
}
