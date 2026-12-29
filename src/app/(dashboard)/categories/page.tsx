"use client";

import { createElement, useMemo, useState } from "react";
import {
  Plus,
  Loader2,
  ChevronDown,
  Folder,
  Tag,
  Trash2,
  MoreHorizontal,
  Search,
  X,
} from "lucide-react";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  useCategories,
  useCreateCategory,
  useCreateSubCategory,
  useDeleteCategory,
  useDeleteSubCategory,
} from "@/hooks/use-accounts";
import { categorySchema, subCategorySchema } from "@/schemas/category";
import { cn } from "@/lib/utils";
import { getIcon } from "@/lib/icons";
import type { CategoryWithSubCategories, SubCategory } from "@/types";

interface CategoryFormValues {
  name: string;
  icon: string;
}

interface SubCategoryFormValues {
  categoryId: string;
  name: string;
  icon: string;
}

export default function CategoriesPage() {
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [isSubCategoryDialogOpen, setIsSubCategoryDialogOpen] = useState(false);
  const [selectedParentCategory, setSelectedParentCategory] = useState<string>("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set()
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "category"; item: CategoryWithSubCategories }
    | { kind: "sub"; item: SubCategory }
    | null
  >(null);

  const { data: categories, isLoading } = useCategories();
  const createCategory = useCreateCategory();
  const createSubCategory = useCreateSubCategory();
  const deleteCategory = useDeleteCategory();
  const deleteSubCategory = useDeleteSubCategory();

  const categoryForm = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema) as never,
    defaultValues: { name: "", icon: "circle" },
  });

  const subCategoryForm = useForm<SubCategoryFormValues>({
    resolver: zodResolver(subCategorySchema) as never,
    defaultValues: { categoryId: "", name: "", icon: "circle" },
  });

  const onCategorySubmit: SubmitHandler<CategoryFormValues> = async (data) => {
    try {
      await createCategory.mutateAsync(data);
      toast.success("Category created successfully");
      categoryForm.reset();
      setIsCategoryDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create category"
      );
    }
  };

  const onSubCategorySubmit: SubmitHandler<SubCategoryFormValues> = async (
    data
  ) => {
    try {
      await createSubCategory.mutateAsync(data);
      toast.success("Sub-category created successfully");
      subCategoryForm.reset();
      setIsSubCategoryDialogOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to create sub-category"
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === "category") {
        await deleteCategory.mutateAsync(deleteTarget.item.id);
        toast.success("Category deleted successfully");
      } else {
        await deleteSubCategory.mutateAsync(deleteTarget.item.id);
        toast.success("Sub-category deleted successfully");
      }
      setDeleteTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : `Failed to delete ${deleteTarget.kind === "category" ? "category" : "sub-category"}`
      );
    }
  };

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  };

  const openSubCategoryDialog = (categoryId: string) => {
    setSelectedParentCategory(categoryId);
    subCategoryForm.setValue("categoryId", categoryId);
    setIsSubCategoryDialogOpen(true);
  };

  const totalSubCategories = useMemo(
    () =>
      categories?.reduce(
        (acc, cat) => acc + (cat.subCategories?.length || 0),
        0
      ) || 0,
    [categories]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCategories = useMemo(() => {
    const list = categories || [];
    if (!normalizedQuery) return list;
    return list.filter((cat) => {
      if (cat.name.toLowerCase().includes(normalizedQuery)) return true;
      return cat.subCategories?.some((sub) =>
        sub.name.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [categories, normalizedQuery]);

  const isDeleting = deleteCategory.isPending || deleteSubCategory.isPending;

  return (
    <div className="min-h-screen bg-background">
      <Header
        title="Categories"
        action={
          <div className="hidden md:flex items-center">
            <Button size="sm" onClick={() => setIsCategoryDialogOpen(true)}>
              <Plus aria-hidden="true" className="h-4 w-4 mr-1.5" />
              Add Category
            </Button>
          </div>
        }
      />

      <div className="px-4 py-5 md:px-6 space-y-5 max-w-6xl mx-auto">
        {/* Compact D08 Summary + Search Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl bg-card border border-border px-3.5 py-2.5 shrink-0">
            <Folder className="h-4 w-4 text-primary" />
            <span className="font-mono text-sm font-bold tabular-nums">
              {categories?.length || 0}
            </span>
            <span className="text-xs text-muted-foreground">categories</span>
            <span className="text-border mx-1">|</span>
            <Tag className="h-4 w-4 text-muted-foreground" />
            <span className="font-mono text-sm font-bold tabular-nums">
              {totalSubCategories}
            </span>
            <span className="text-xs text-muted-foreground">sub-categories</span>
          </div>

          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            />
            <Input
              aria-label="Search categories"
              placeholder="Search categories or sub-categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-8 bg-card border-border"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Categories Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-16 rounded-2xl" />
            ))}
          </div>
        ) : !categories?.length ? (
          <div className="rounded-2xl border border-dashed border-border bg-card py-12 px-4 text-center">
            <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4">
              <Folder className="h-7 w-7 text-muted-foreground/60" />
            </div>
            <h3 className="font-semibold mb-1">No categories yet</h3>
            <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">
              Create categories to organize your transactions.
            </p>
            <Button onClick={() => setIsCategoryDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" />
              Add Category
            </Button>
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card py-10 text-center">
            <p className="text-sm text-muted-foreground">
              No categories match &quot;{searchQuery}&quot;
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start animate-list-stagger">
            {filteredCategories.map((category) => {
              const autoExpand = Boolean(
                normalizedQuery &&
                  category.subCategories?.some((s) =>
                    s.name.toLowerCase().includes(normalizedQuery)
                  )
              );
              const isExpanded =
                autoExpand || expandedCategories.has(category.id);
              const subCount = category.subCategories?.length || 0;

              return (
                <Collapsible
                  key={category.id}
                  open={isExpanded}
                  onOpenChange={() => toggleCategory(category.id)}
                >
                  <div className="rounded-2xl bg-card border border-border overflow-hidden transition-colors hover:border-outline">
                    <CollapsibleTrigger className="w-full">
                      <div className="flex items-center gap-3 p-3.5 hover:bg-secondary/40 transition-colors">
                        <div
                          className={cn(
                            "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                            isExpanded
                              ? "bg-primary/15 text-primary"
                              : "bg-secondary text-muted-foreground"
                          )}
                        >
                          {createElement(getIcon(category.icon), {
                            className: "h-4 w-4",
                          })}
                        </div>

                        <div className="flex-1 text-left min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm truncate">
                              {category.name}
                            </span>
                            {category.isSystem && (
                              <Badge
                                variant="secondary"
                                className="text-[10px] px-1.5 py-0 h-4 shrink-0"
                              >
                                System
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                            {subCount} sub-categor{subCount === 1 ? "y" : "ies"}
                          </p>
                        </div>

                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Add sub-category to ${category.name}`}
                            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                            onClick={() => openSubCategoryDialog(category.id)}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>

                          {!category.isSystem && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Actions for ${category.name}`}
                                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: "category",
                                      item: category,
                                    })
                                  }
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Delete Category
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}

                          <ChevronDown
                            className={cn(
                              "h-4 w-4 text-muted-foreground transition-transform duration-200 shrink-0",
                              isExpanded && "rotate-180"
                            )}
                          />
                        </div>
                      </div>
                    </CollapsibleTrigger>

                    <CollapsibleContent>
                      <div className="border-t border-border bg-background/40">
                        {subCount === 0 ? (
                          <div className="px-4 py-5 text-center">
                            <p className="text-xs text-muted-foreground mb-2.5">
                              No sub-categories yet
                            </p>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openSubCategoryDialog(category.id)}
                            >
                              <Plus className="h-3.5 w-3.5 mr-1" />
                              Add Sub-category
                            </Button>
                          </div>
                        ) : (
                          <div className="divide-y divide-border">
                            {category.subCategories?.map((subCategory) => (
                              <div
                                key={subCategory.id}
                                className="flex items-center justify-between px-3.5 py-2.5 hover:bg-secondary/40 transition-colors group"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-7 h-7 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                                    {createElement(getIcon(subCategory.icon), {
                                      className:
                                        "h-3.5 w-3.5 text-muted-foreground",
                                    })}
                                  </div>
                                  <span className="text-sm truncate">
                                    {subCategory.name}
                                  </span>
                                  {subCategory.isSystem && (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] px-1.5 py-0 h-4 opacity-70 shrink-0"
                                    >
                                      System
                                    </Badge>
                                  )}
                                </div>
                                {!subCategory.isSystem && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Delete ${subCategory.name}`}
                                    className="h-7 w-7 md:opacity-0 md:group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive shrink-0"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "sub",
                                        item: subCategory,
                                      })
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </CollapsibleContent>
                  </div>
                </Collapsible>
              );
            })}
          </div>
        )}

        {/* Mobile Floating Action Button (D08 Signal Blue) */}
        <Button
          size="lg"
          aria-label="Add category"
          onClick={() => setIsCategoryDialogOpen(true)}
          className="md:hidden fixed right-4 bottom-24 h-14 w-14 rounded-full fab-modern z-30"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      {/* Add Category Dialog */}
      <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Add New Category</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={categoryForm.handleSubmit(onCategorySubmit)}
            noValidate
            className="space-y-4 mt-2"
          >
            <div className="space-y-2">
              <Label htmlFor="category-name">Category Name</Label>
              <Input
                id="category-name"
                placeholder="e.g., Coffee"
                aria-invalid={!!categoryForm.formState.errors.name}
                aria-describedby={
                  categoryForm.formState.errors.name
                    ? "category-name-error"
                    : undefined
                }
                {...categoryForm.register("name")}
                className={cn(
                  categoryForm.formState.errors.name && "border-destructive"
                )}
              />
              {categoryForm.formState.errors.name && (
                <p
                  id="category-name-error"
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {categoryForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="category-icon">Icon Name (Lucide icon)</Label>
              <Input
                id="category-icon"
                placeholder="e.g., Coffee, ShoppingCart"
                {...categoryForm.register("icon")}
              />
              <p className="text-xs text-muted-foreground">
                Find icons at lucide.dev/icons
              </p>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={createCategory.isPending}
            >
              {createCategory.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Category"
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Sub-category Dialog */}
      <Dialog
        open={isSubCategoryDialogOpen}
        onOpenChange={setIsSubCategoryDialogOpen}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Add Sub-category</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={subCategoryForm.handleSubmit(onSubCategorySubmit)}
            noValidate
            className="space-y-4 mt-2"
          >
            <div className="space-y-2">
              <Label htmlFor="parent-category">Parent Category</Label>
              <Select
                value={selectedParentCategory}
                onValueChange={(value) => {
                  setSelectedParentCategory(value);
                  subCategoryForm.setValue("categoryId", value);
                }}
              >
                <SelectTrigger id="parent-category" className="w-full">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories?.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sub-category-name">Sub-category Name</Label>
              <Input
                id="sub-category-name"
                placeholder="e.g., Cappuccino"
                aria-invalid={!!subCategoryForm.formState.errors.name}
                aria-describedby={
                  subCategoryForm.formState.errors.name
                    ? "sub-category-name-error"
                    : undefined
                }
                {...subCategoryForm.register("name")}
                className={cn(
                  subCategoryForm.formState.errors.name && "border-destructive"
                )}
              />
              {subCategoryForm.formState.errors.name && (
                <p
                  id="sub-category-name-error"
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {subCategoryForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="sub-category-icon">Icon Name (Lucide icon)</Label>
              <Input
                id="sub-category-icon"
                placeholder="e.g., Coffee"
                {...subCategoryForm.register("icon")}
              />
              <p className="text-xs text-muted-foreground">
                Find icons at lucide.dev/icons
              </p>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={createSubCategory.isPending}
            >
              {createSubCategory.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Sub-category"
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* In-App Delete Confirmation Dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              Delete{" "}
              {deleteTarget?.kind === "category" ? "category" : "sub-category"}?
            </DialogTitle>
            <DialogDescription>
              This will delete{" "}
              <span className="font-medium text-foreground">
                {deleteTarget?.item.name}
              </span>
              {deleteTarget?.kind === "category"
                ? " and all its sub-categories."
                : "."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
